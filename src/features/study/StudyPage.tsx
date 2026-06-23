import { useMutation, useQuery } from "@tanstack/react-query"
import {
	Alert,
	Autocomplete,
	Box,
	Button,
	Chip,
	CircularProgress,
	Dialog,
	DialogActions,
	DialogContent,
	DialogTitle,
	IconButton,
	InputAdornment,
	MenuItem,
	Paper,
	Stack,
	Tooltip,
	ToggleButton,
	ToggleButtonGroup,
	TextField,
	Typography
} from "@mui/material"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import useMediaQuery from "@mui/material/useMediaQuery"
import { alpha, useTheme } from "@mui/material/styles"
import { listCategories } from "@/shared/api/categoriesApi"
import { getMainSettings } from "@/shared/api/settingsApi"
import { updateCard } from "@/shared/api/cardsApi"
import {
	createReview,
	listAllCards,
	listAllSchedules,
	listDueSchedules,
	listNewCards,
	listReviewsFrom,
	patchCardStatus,
	pickStudyQueue,
	upsertSchedule
} from "@/shared/api/studyApi"
import {
	computeNextSchedule,
	defaultScheduleSeed
} from "@/shared/lib/studyScheduler"
import { getLanguageMeta } from "@/shared/lib/languages"
import {
	cardStatusSchema,
	cardTypeSchema,
	type Card,
	type CardStatus,
	type CardType
} from "@/shared/types/card"
import type { ReviewReason, ReviewResult, Schedule } from "@/shared/types/study"
import { useUiStore } from "@/store/uiStore"
import { MetricCard } from "@/shared/ui/MetricCard"
import { SectionCard } from "@/shared/ui/SectionCard"
import { AddToWordListButton } from "@/shared/ui/AddToWordListButton"
import { IconInfoCircle } from "@tabler/icons-react"

type QueueItem = {
	card: Card
	schedule: Schedule | null
}

type StudySessionData = {
	settings: Awaited<ReturnType<typeof getMainSettings>>
	allCards: Card[]
	queue: QueueItem[]
	replayTodayQueue: QueueItem[]
}

type LinkedVariantPracticeItem = {
	cardId: string
	prompt: string
	answer: string
	label: string
}

type StudyLanguageEntry = {
	slot: "lang1" | "lang2" | "lang3"
	code: string
	text: string
}

type CardEditDraft = {
	type: CardType
	lang1Text: string
	lang2Text: string
	lang3Text: string
	categoryId: string
	subcategories: string[]
	status: CardStatus
	tagsText: string
	notes: string
	variantLabel: string
	hint: string
	explanation: string
	audioLang1: string
	audioLang2: string
	audioLang3: string
}

type AudioSlot = "lang1" | "lang2" | "lang3"

const reviewReasonOptions: Array<{ value: ReviewReason; label: string }> = [
	{ value: "typedWrong", label: "La escribi mal" },
	{ value: "confused", label: "La confundi con otra" },
	{ value: "noIdea", label: "No tenia ni idea" }
]

function getCardLanguageEntries(card: Card): StudyLanguageEntry[] {
	return [
		{ slot: "lang1", code: card.lang1Code ?? "es", text: card.lang1Text ?? "" },
		{ slot: "lang2", code: card.lang2Code ?? "en", text: card.lang2Text ?? "" },
		{ slot: "lang3", code: card.lang3Code ?? "de", text: card.lang3Text ?? "" }
	]
}

function getUniqueLanguageCodes(entries: StudyLanguageEntry[]): string[] {
	const unique: string[] = []
	entries.forEach((entry) => {
		if (entry.text.trim() && !unique.includes(entry.code)) {
			unique.push(entry.code)
		}
	})
	return unique
}

function getEntryByCode(
	entries: StudyLanguageEntry[],
	code: string
): StudyLanguageEntry | null {
	return (
		entries.find((entry) => entry.code === code && entry.text.trim()) ?? null
	)
}

function buildDirectionLabel(fromCode: string, toCode: string): string {
	const from = getLanguageMeta(fromCode)
	const to = getLanguageMeta(toCode)
	return `${from.flag} ${from.label} to ${to.flag} ${to.label}`
}

function getNextDistinctCode(codes: string[], excludedCode: string): string {
	return codes.find((code) => code !== excludedCode) ?? excludedCode
}

function normalizeText(value: string): string {
	return value
		.toLowerCase()
		.normalize("NFD")
		.replace(/[\u0300-\u036f]/g, "")
		.replace(/[^a-z0-9\s]/g, "")
		.replace(/\s+/g, " ")
		.trim()
}

function diffChars(typed: string, expected: string) {
	const matrix: number[][] = Array(typed.length + 1)
		.fill(null)
		.map(() => Array(expected.length + 1).fill(0))

	for (let i = 1; i <= typed.length; i++) {
		for (let j = 1; j <= expected.length; j++) {
			if (typed[i - 1] === expected[j - 1]) {
				matrix[i][j] = matrix[i - 1][j - 1] + 1
			} else {
				matrix[i][j] = Math.max(matrix[i - 1][j], matrix[i][j - 1])
			}
		}
	}

	const result: { type: "match" | "insertion" | "deletion"; value: string }[] = []
	let i = typed.length
	let j = expected.length

	while (i > 0 || j > 0) {
		if (i > 0 && j > 0 && typed[i - 1] === expected[j - 1]) {
			result.push({ type: "match", value: typed[i - 1] })
			i--
			j--
		} else if (j > 0 && (i === 0 || matrix[i][j - 1] >= matrix[i - 1][j])) {
			result.push({ type: "insertion", value: expected[j - 1] })
			j--
		} else {
			result.push({ type: "deletion", value: typed[i - 1] })
			i--
		}
	}

	result.reverse()

	const merged: { type: "match" | "insertion" | "deletion"; value: string }[] = []
	for (const token of result) {
		const last = merged[merged.length - 1]
		if (last && last.type === token.type) {
			last.value += token.value
		} else {
			merged.push({ ...token })
		}
	}

	return merged
}

function VisualDiff({ typed, expected }: { typed: string; expected: string }) {
	if (!typed.trim()) {
		return (
			<Typography
				variant='body2'
				color='text.secondary'
				sx={{ fontStyle: "italic" }}
			>
				No escribiste nada
			</Typography>
		)
	}

	const diff = diffChars(typed, expected)

	return (
		<Box
			sx={{
				fontFamily: "monospace",
				fontSize: "1.1rem",
				bgcolor: "background.paper",
				p: 1.5,
				borderRadius: 1,
				border: "1px solid",
				borderColor: "divider",
				whiteSpace: "pre-wrap",
				wordBreak: "break-word",
				lineHeight: 1.5
			}}
		>
			{diff.map((token, index) => {
				if (token.type === "match") {
					return (
						<span
							key={index}
							style={{
								color: "#2e7d32",
								backgroundColor: "#e8f5e9",
								padding: "2px 1px"
							}}
						>
							{token.value}
						</span>
					)
				} else if (token.type === "deletion") {
					return (
						<span
							key={index}
							style={{
								color: "#c62828",
								backgroundColor: "#ffebee",
								textDecoration: "line-through",
								padding: "2px 1px"
							}}
						>
							{token.value}
						</span>
					)
				} else {
					return (
						<span
							key={index}
							style={{
								color: "#c62828",
								backgroundColor: "#ffebee",
								fontWeight: "bold",
								borderBottom: "2px dashed #c62828",
								padding: "2px 1px"
							}}
						>
							{token.value}
						</span>
					)
				}
			})}
		</Box>
	)
}

function buildProgressiveHint(
	answer: string,
	hintLevel: number
): string | null {
	const trimmed = answer.trim()
	if (!trimmed || hintLevel <= 0) {
		return null
	}

	if (hintLevel === 1) {
		return null
	}

	const revealCount = hintLevel - 1
	const compact = Array.from(trimmed)
		.filter((char) => char.trim() !== "")
		.join("")
	return compact.slice(0, Math.min(revealCount, compact.length))
}

function getCharactersHintText(answer: string): string {
	const trimmed = answer.trim()
	const lettersOnlyCount = Array.from(trimmed).filter((char) =>
		/[\p{L}\p{N}]/u.test(char)
	).length
	return `${lettersOnlyCount} caracteres`
}

function resolveCardTextByCodes(
	card: Card,
	fromCode: string,
	toCode: string
): { prompt: string; answer: string } | null {
	const entries = getCardLanguageEntries(card)
	const codes = getUniqueLanguageCodes(entries)
	if (codes.length === 0) {
		return null
	}

	const from =
		getEntryByCode(entries, fromCode) ?? getEntryByCode(entries, codes[0])
	if (!from) {
		return null
	}

	const requestedToCode =
		toCode === from.code ? getNextDistinctCode(codes, from.code) : toCode
	const to =
		getEntryByCode(entries, requestedToCode) ??
		getEntryByCode(entries, getNextDistinctCode(codes, from.code))
	if (!to) {
		return null
	}

	return {
		prompt: from.text,
		answer: to.text
	}
}

export function StudyPage() {
	const theme = useTheme()
	const isMobile = useMediaQuery(theme.breakpoints.down("sm"))
	const { studyFromLanguageCode, studyToLanguageCode, setStudyDirection } =
		useUiStore()
	const [queue, setQueue] = useState<QueueItem[]>([])
	const [showAnswer, setShowAnswer] = useState(false)
	const [startedAt, setStartedAt] = useState<number>(Date.now())
	const [initialQueueLength, setInitialQueueLength] = useState(0)
	const [fromLanguageCode, setFromLanguageCode] = useState<string>(
		studyFromLanguageCode || "es"
	)
	const [toLanguageCode, setToLanguageCode] = useState<string>(
		studyToLanguageCode || "en"
	)
	const [focusMode, setFocusMode] = useState(false)
	const [bidirectionalMode, setBidirectionalMode] = useState(false)
	const [voiceMode, setVoiceMode] = useState(false)
	const [typedAnswer, setTypedAnswer] = useState("")
	const [reverseTypedAnswer, setReverseTypedAnswer] = useState("")
	const [hintLevel, setHintLevel] = useState(0)
	const [variantPracticeActive, setVariantPracticeActive] = useState(false)
	const [variantOrder, setVariantOrder] = useState<LinkedVariantPracticeItem[]>(
		[]
	)
	const [variantIndex, setVariantIndex] = useState(0)
	const [variantInput, setVariantInput] = useState("")
	const [variantChecked, setVariantChecked] = useState(false)
	const [variantResult, setVariantResult] = useState<boolean | null>(null)
	const [variantCorrectCount, setVariantCorrectCount] = useState(0)
	const [mobileKeyboardInset, setMobileKeyboardInset] = useState(0)
	const [pendingKeyboardReopen, setPendingKeyboardReopen] = useState(false)
	const [shortcutsOpen, setShortcutsOpen] = useState(false)
	const [repeatReason, setRepeatReason] = useState<ReviewReason>("noIdea")
	const [editOpen, setEditOpen] = useState(false)
	const [editDraft, setEditDraft] = useState<CardEditDraft | null>(null)
	const [recordingSlot, setRecordingSlot] = useState<AudioSlot | null>(null)
	const mediaRecorderRef = useRef<MediaRecorder | null>(null)
	const mediaStreamRef = useRef<MediaStream | null>(null)
	const primaryAnswerInputRef = useRef<HTMLInputElement | null>(null)

	const closeMobileKeyboard = useCallback(() => {
		if (!isMobile) {
			return
		}

		const active = document.activeElement as HTMLElement | null
		if (!active) {
			return
		}

		const isInputLike =
			active.tagName === "INPUT" ||
			active.tagName === "TEXTAREA" ||
			active.isContentEditable

		if (isInputLike) {
			active.blur()
		}
	}, [isMobile])

	const categoriesQuery = useQuery({
		queryKey: ["categories"],
		queryFn: listCategories
	})

	const sessionQuery = useQuery({
		queryKey: ["study", "session"],
		refetchOnWindowFocus: false,
		queryFn: async (): Promise<StudySessionData> => {
			const settings = await getMainSettings()
			const todayStart = new Date()
			todayStart.setHours(0, 0, 0, 0)

			const [dueSchedules, newCards, allCards, allSchedules, todayReviews] =
				await Promise.all([
					listDueSchedules(new Date().toISOString()),
					listNewCards(),
					listAllCards(),
					listAllSchedules(),
					listReviewsFrom(todayStart.toISOString())
				])

			const scheduleByCardId = new Map(
				allSchedules.map((schedule) => [schedule.cardId, schedule])
			)
			const cardById = new Map(allCards.map((card) => [card.id, card]))

			const reviewedTodayIds = Array.from(
				new Set(
					todayReviews
						.sort(
							(a, b) =>
								new Date(b.reviewedAt).getTime() -
								new Date(a.reviewedAt).getTime()
						)
						.map((review) => review.cardId)
				)
			)

			const replayTodayQueue: QueueItem[] = reviewedTodayIds
				.map((cardId) => {
					const card = cardById.get(cardId)
					if (!card) {
						return null
					}

					return {
						card,
						schedule: scheduleByCardId.get(cardId) ?? null
					}
				})
				.filter((item): item is QueueItem => Boolean(item))

			return {
				settings,
				allCards,
				queue: pickStudyQueue({
					dueSchedules,
					newCards,
					dailyReviewLimit:
						settings.studyQueueMode === "all"
							? dueSchedules.length
							: settings.dailyReviewLimit,
					dailyNewLimit:
						settings.studyQueueMode === "all"
							? newCards.length
							: settings.dailyNewLimit,
					studyOrder: settings.studyOrder
				}),
				replayTodayQueue
			}
		}
	})

	useEffect(() => {
		setFromLanguageCode(studyFromLanguageCode || "es")
		setToLanguageCode(studyToLanguageCode || "en")
	}, [studyFromLanguageCode, studyToLanguageCode])

	useEffect(() => {
		if (!sessionQuery.data) {
			return
		}

		setQueue(sessionQuery.data.queue)
		setInitialQueueLength(sessionQuery.data.queue.length)
		setShowAnswer(false)
		setTypedAnswer("")
		setReverseTypedAnswer("")
		setHintLevel(0)
		setStartedAt(Date.now())
		setVariantPracticeActive(false)
		setVariantOrder([])
		setVariantIndex(0)
		setVariantInput("")
		setVariantChecked(false)
		setVariantResult(null)
		setVariantCorrectCount(0)
		setRepeatReason("noIdea")
	}, [sessionQuery.data])

	const current = queue[0] ?? null

	useEffect(() => {
		if (!current) {
			return
		}

		setShowAnswer(false)
		setTypedAnswer("")
		setReverseTypedAnswer("")
		setHintLevel(0)
		setStartedAt(Date.now())
		setVariantPracticeActive(false)
		setVariantOrder([])
		setVariantIndex(0)
		setVariantInput("")
		setVariantChecked(false)
		setVariantResult(null)
		setVariantCorrectCount(0)
		setRepeatReason("noIdea")
	}, [current?.card.id])

	useEffect(() => {
		if (!current || showAnswer || variantPracticeActive) {
			return
		}

		const focusInput = () => {
			const input = primaryAnswerInputRef.current
			if (!input) {
				return
			}

			input.focus({ preventScroll: true })
			const endPos = input.value.length
			input.setSelectionRange(endPos, endPos)
		}

		const rafId = window.requestAnimationFrame(focusInput)
		const timeoutId = pendingKeyboardReopen
			? window.setTimeout(() => {
					focusInput()
					setPendingKeyboardReopen(false)
				}, 140)
			: null

		return () => {
			window.cancelAnimationFrame(rafId)
			if (timeoutId !== null) {
				window.clearTimeout(timeoutId)
			}
		}
	}, [current, pendingKeyboardReopen, showAnswer, variantPracticeActive])

	useEffect(() => {
		if (isMobile) {
			setFocusMode(true)
		}
	}, [isMobile])

	useEffect(() => {
		if (!isMobile || !focusMode) {
			return
		}

		const body = document.body
		const html = document.documentElement
		const previousBodyOverflow = body.style.overflow
		const previousHtmlOverflow = html.style.overflow
		const previousOverscrollBehavior = body.style.overscrollBehaviorY

		body.style.overflow = "hidden"
		html.style.overflow = "hidden"
		body.style.overscrollBehaviorY = "none"

		return () => {
			body.style.overflow = previousBodyOverflow
			html.style.overflow = previousHtmlOverflow
			body.style.overscrollBehaviorY = previousOverscrollBehavior
		}
	}, [focusMode, isMobile])

	useEffect(() => {
		if (!isMobile || !focusMode || !window.visualViewport) {
			setMobileKeyboardInset(0)
			return
		}

		const viewport = window.visualViewport

		const updateKeyboardInset = () => {
			const nextInset = Math.max(
				0,
				Math.round(window.innerHeight - viewport.height - viewport.offsetTop)
			)
			setMobileKeyboardInset(nextInset)
		}

		updateKeyboardInset()
		viewport.addEventListener("resize", updateKeyboardInset)
		viewport.addEventListener("scroll", updateKeyboardInset)

		return () => {
			viewport.removeEventListener("resize", updateKeyboardInset)
			viewport.removeEventListener("scroll", updateKeyboardInset)
		}
	}, [focusMode, isMobile])

	useEffect(() => {
		if (!isMobile || !focusMode || mobileKeyboardInset === 0) {
			return
		}

		const active = document.activeElement as HTMLElement | null
		if (!active) {
			return
		}

		const isInputLike =
			active.tagName === "INPUT" ||
			active.tagName === "TEXTAREA" ||
			active.isContentEditable

		if (!isInputLike) {
			return
		}

		const rafId = window.requestAnimationFrame(() => {
			active.scrollIntoView({ block: "center", behavior: "smooth" })
		})

		return () => window.cancelAnimationFrame(rafId)
	}, [focusMode, isMobile, mobileKeyboardInset])

	useEffect(() => {
		if (!current) {
			setFocusMode(false)
		}
	}, [current])

	useEffect(() => {
		window.dispatchEvent(
			new CustomEvent("study-focus-mode-change", { detail: { focusMode } })
		)

		return () => {
			window.dispatchEvent(
				new CustomEvent("study-focus-mode-change", {
					detail: { focusMode: false }
				})
			)
		}
	}, [focusMode])

	useEffect(() => {
		const onExitRequest = () => {
			setFocusMode(false)
		}

		window.addEventListener("study-focus-exit-request", onExitRequest)
		return () =>
			window.removeEventListener("study-focus-exit-request", onExitRequest)
	}, [])

	const reviewMutation = useMutation({
		mutationFn: async (input: {
			result: ReviewResult
			reason?: ReviewReason
		}) => {
			if (!current) {
				return
			}

			const seed = current.schedule
				? {
						intervalDays: current.schedule.intervalDays,
						easeFactor: current.schedule.easeFactor,
						repetition: current.schedule.repetition,
						lapses: current.schedule.lapses
					}
				: defaultScheduleSeed

			const next = computeNextSchedule(seed, input.result)
			const responseTimeMs = Date.now() - startedAt

			await Promise.all([
				upsertSchedule(current.card.id, next.schedule),
				createReview(
					current.card.id,
					input.result,
					responseTimeMs,
					input.reason
				),
				patchCardStatus(current.card.id, next.nextStatus)
			])

			setQueue((prev) => prev.slice(1))
		}
	})

	const cardsLeft = queue.length

	const getCardAudioBySlot = useCallback(
		(card: Card, slot: AudioSlot): string => {
			if (slot === "lang1") {
				return card.audioLang1 ?? ""
			}
			if (slot === "lang2") {
				return card.audioLang2 ?? ""
			}
			return card.audioLang3 ?? ""
		},
		[]
	)

	const setDraftAudioBySlot = useCallback((slot: AudioSlot, value: string) => {
		setEditDraft((prev) => {
			if (!prev) {
				return prev
			}

			if (slot === "lang1") {
				return { ...prev, audioLang1: value }
			}
			if (slot === "lang2") {
				return { ...prev, audioLang2: value }
			}
			return { ...prev, audioLang3: value }
		})
	}, [])

	const getDraftAudioBySlot = useCallback(
		(draft: CardEditDraft | null, slot: AudioSlot): string => {
			if (!draft) {
				return ""
			}
			if (slot === "lang1") {
				return draft.audioLang1
			}
			if (slot === "lang2") {
				return draft.audioLang2
			}
			return draft.audioLang3
		},
		[]
	)

	const playAudioUrl = useCallback((url: string) => {
		if (!url) {
			return
		}

		const audio = new Audio(url)
		void audio.play()
	}, [])

	const stopRecording = useCallback(() => {
		const recorder = mediaRecorderRef.current
		if (!recorder) {
			return
		}

		recorder.stop()
	}, [])

	const startRecording = useCallback(
		async (slot: AudioSlot) => {
			if (
				!navigator.mediaDevices?.getUserMedia ||
				typeof MediaRecorder === "undefined"
			) {
				return
			}

			try {
				const stream = await navigator.mediaDevices.getUserMedia({
					audio: true
				})
				const chunks: Blob[] = []
				const recorder = new MediaRecorder(stream)

				mediaStreamRef.current = stream
				mediaRecorderRef.current = recorder
				setRecordingSlot(slot)

				recorder.ondataavailable = (event) => {
					if (event.data.size > 0) {
						chunks.push(event.data)
					}
				}

				recorder.onstop = () => {
					const blob = new Blob(chunks, {
						type: recorder.mimeType || "audio/webm"
					})
					const reader = new FileReader()
					reader.onloadend = () => {
						setDraftAudioBySlot(slot, String(reader.result ?? ""))
					}
					reader.readAsDataURL(blob)

					stream.getTracks().forEach((track) => track.stop())
					mediaRecorderRef.current = null
					mediaStreamRef.current = null
					setRecordingSlot(null)
				}

				recorder.start()
			} catch {
				setRecordingSlot(null)
			}
		},
		[setDraftAudioBySlot]
	)

	const onAudioFileSelected = useCallback(
		(slot: AudioSlot, file: File | null) => {
			if (!file) {
				return
			}

			const reader = new FileReader()
			reader.onloadend = () => {
				setDraftAudioBySlot(slot, String(reader.result ?? ""))
			}
			reader.readAsDataURL(file)
		},
		[setDraftAudioBySlot]
	)

	useEffect(() => {
		return () => {
			if (
				mediaRecorderRef.current &&
				mediaRecorderRef.current.state !== "inactive"
			) {
				mediaRecorderRef.current.stop()
			}
			mediaStreamRef.current?.getTracks().forEach((track) => track.stop())
		}
	}, [])

	const editCardMutation = useMutation({
		mutationFn: async (draft: CardEditDraft) => {
			if (!current) {
				return null
			}

			return updateCard(current.card.id, {
				type: draft.type,
				lang1Code: current.card.lang1Code,
				lang2Code: current.card.lang2Code,
				lang3Code: current.card.lang3Code,
				lang1Text: draft.lang1Text,
				lang2Text: draft.lang2Text,
				lang3Text: draft.lang3Text,
				categoryId: draft.categoryId,
				subcategories: draft.subcategories,
				status: draft.status,
				tags: draft.tagsText
					.split(",")
					.map((tag) => tag.trim())
					.filter(Boolean),
				notes: draft.notes,
				baseCardId: current.card.baseCardId,
				variantLabel: draft.variantLabel,
				hint: draft.hint,
				explanation: draft.explanation,
				audioLang1: draft.audioLang1,
				audioLang2: draft.audioLang2,
				audioLang3: draft.audioLang3,
				variants: current.card.variants,
				source: current.card.source,
				linkedCardIds: []
			})
		},
		onSuccess: (updated) => {
			if (!updated) {
				return
			}

			setQueue((prev) =>
				prev.map((item) =>
					item.card.id === updated.id ? { ...item, card: updated } : item
				)
			)
			setEditOpen(false)
		}
	})

	const completedCount = Math.max(0, initialQueueLength - cardsLeft)
	const languageEntries = useMemo(() => {
		if (!current) {
			return [] as StudyLanguageEntry[]
		}

		return getCardLanguageEntries(current.card)
	}, [current])

	const availableCodes = useMemo(
		() => getUniqueLanguageCodes(languageEntries),
		[languageEntries]
	)

	useEffect(() => {
		if (availableCodes.length === 0) {
			return
		}

		if (!availableCodes.includes(fromLanguageCode)) {
			setFromLanguageCode(availableCodes[0])
		}

		if (
			!availableCodes.includes(toLanguageCode) ||
			toLanguageCode === fromLanguageCode
		) {
			setToLanguageCode(getNextDistinctCode(availableCodes, fromLanguageCode))
		}
	}, [availableCodes, fromLanguageCode, toLanguageCode])

	useEffect(() => {
		if (
			!fromLanguageCode ||
			!toLanguageCode ||
			fromLanguageCode === toLanguageCode
		) {
			return
		}
		setStudyDirection(fromLanguageCode, toLanguageCode)
	}, [fromLanguageCode, setStudyDirection, toLanguageCode])

	const cardText = useMemo(() => {
		if (!current || availableCodes.length === 0) {
			return null
		}

		const from =
			getEntryByCode(languageEntries, fromLanguageCode) ??
			getEntryByCode(languageEntries, availableCodes[0])
		if (!from) {
			return null
		}

		const requestedToCode =
			toLanguageCode === from.code
				? getNextDistinctCode(availableCodes, from.code)
				: toLanguageCode
		const to =
			getEntryByCode(languageEntries, requestedToCode) ??
			getEntryByCode(
				languageEntries,
				getNextDistinctCode(availableCodes, from.code)
			)

		if (!to) {
			return null
		}

		return {
			prompt: from.text,
			answer: to.text,
			fromCode: from.code,
			toCode: to.code,
			label: buildDirectionLabel(from.code, to.code)
		}
	}, [
		availableCodes,
		current,
		fromLanguageCode,
		languageEntries,
		toLanguageCode
	])

	const slotLabels = useMemo(() => {
		const settings = sessionQuery.data?.settings
		return {
			lang1: getLanguageMeta(settings?.language1Code ?? "es").label,
			lang2: getLanguageMeta(settings?.language2Code ?? "en").label,
			lang3: getLanguageMeta(settings?.language3Code ?? "de").label
		} as const
	}, [sessionQuery.data?.settings])

	const secondaryTargetEntry = useMemo(() => {
		if (!cardText) {
			return null
		}

		return (
			languageEntries.find(
				(entry) =>
					entry.code !== cardText.fromCode &&
					entry.code !== cardText.toCode &&
					entry.text.trim()
			) ?? null
		)
	}, [cardText, languageEntries])

	const dualModeActive = bidirectionalMode && Boolean(secondaryTargetEntry)
	const primaryTargetEntry = useMemo(() => {
		if (!cardText) {
			return null
		}
		return getEntryByCode(languageEntries, cardText.toCode)
	}, [cardText, languageEntries])

	const primaryHintCharactersText = useMemo(() => {
		if (hintLevel < 1 || !cardText) {
			return ""
		}
		return getCharactersHintText(cardText.answer)
	}, [cardText, hintLevel])

	const secondaryHintCharactersText = useMemo(() => {
		if (hintLevel < 1 || !secondaryTargetEntry) {
			return ""
		}
		return getCharactersHintText(secondaryTargetEntry.text)
	}, [hintLevel, secondaryTargetEntry])

	const primaryTargetAudioUrl = useMemo(() => {
		if (!current || !primaryTargetEntry) {
			return ""
		}
		return getCardAudioBySlot(current.card, primaryTargetEntry.slot)
	}, [current, getCardAudioBySlot, primaryTargetEntry])

	const secondaryTargetAudioUrl = useMemo(() => {
		if (!current || !secondaryTargetEntry) {
			return ""
		}
		return getCardAudioBySlot(current.card, secondaryTargetEntry.slot)
	}, [current, getCardAudioBySlot, secondaryTargetEntry])

	const allSubcategoryOptions = useMemo(() => {
		const displayByNormalized = new Map<string, string>()

		;(sessionQuery.data?.allCards ?? []).forEach((card) => {
			;(card.subcategories ?? []).forEach((subcategory) => {
				const trimmed = subcategory.trim()
				const normalized = normalizeText(trimmed)
				if (!trimmed || displayByNormalized.has(normalized)) {
					return
				}
				displayByNormalized.set(normalized, trimmed)
			})
		})

		return Array.from(displayByNormalized.values()).sort((a, b) =>
			a.localeCompare(b, "es", { sensitivity: "base" })
		)
	}, [sessionQuery.data?.allCards])

	const editCategories = useMemo(() => {
		const categories = (categoriesQuery.data ?? []).map((category) => ({
			id: category.id,
			name: category.name
		}))
		if (
			current?.card.categoryId &&
			!categories.some((category) => category.id === current.card.categoryId)
		) {
			categories.push({
				id: current.card.categoryId,
				name: current.card.categoryId
			})
		}
		return categories
	}, [categoriesQuery.data, current?.card.categoryId])

	const linkedVariantItems = useMemo(() => {
		if (!current || !sessionQuery.data?.allCards) {
			return [] as LinkedVariantPracticeItem[]
		}

		const rootId = current.card.baseCardId ?? current.card.id
		const linkedCards = sessionQuery.data.allCards.filter((card) => {
			if (card.id === current.card.id) {
				return false
			}

			if (card.id === rootId) {
				return true
			}

			return card.baseCardId === rootId
		})

		const dedup = new Set<string>()
		const items: LinkedVariantPracticeItem[] = []

		linkedCards.forEach((card) => {
			const text = resolveCardTextByCodes(
				card,
				fromLanguageCode,
				toLanguageCode
			)
			if (!text) {
				return
			}

			const label = card.variantLabel?.trim()
				? `${text.prompt} (${card.variantLabel.trim()})`
				: text.prompt
			const key = `${normalizeText(label)}|${normalizeText(text.answer)}`
			if (dedup.has(key)) {
				return
			}

			dedup.add(key)
			items.push({
				cardId: card.id,
				prompt: text.prompt,
				answer: text.answer,
				label
			})
		})

		return items
	}, [current, fromLanguageCode, sessionQuery.data?.allCards, toLanguageCode])

	const currentVariant = variantPracticeActive
		? (variantOrder[variantIndex] ?? null)
		: null
	const variantDone =
		variantPracticeActive &&
		variantOrder.length > 0 &&
		variantIndex >= variantOrder.length

	const startVariantPractice = useCallback(() => {
		if (!linkedVariantItems.length) {
			return
		}

		setVariantPracticeActive(true)
		setVariantOrder(linkedVariantItems)
		setVariantIndex(0)
		setVariantInput("")
		setVariantChecked(false)
		setVariantResult(null)
		setVariantCorrectCount(0)
	}, [linkedVariantItems])

	const checkVariant = useCallback(() => {
		if (!currentVariant || !cardText) {
			return
		}

		const isCorrect =
			normalizeText(variantInput) === normalizeText(currentVariant.answer)
		setVariantChecked(true)
		setVariantResult(isCorrect)
		if (isCorrect) {
			setVariantCorrectCount((prev) => prev + 1)
		}
	}, [currentVariant, variantInput])

	const nextVariant = useCallback(() => {
		if (variantIndex >= variantOrder.length - 1) {
			setVariantIndex(variantOrder.length)
			return
		}

		setVariantIndex((prev) => prev + 1)
		setVariantInput("")
		setVariantChecked(false)
		setVariantResult(null)
	}, [variantIndex, variantOrder.length])

	const handleReview = useCallback(
		(result: ReviewResult) => {
			if (!current || reviewMutation.isPending) {
				return
			}

			closeMobileKeyboard()
			if (isMobile) {
				setPendingKeyboardReopen(true)
			}

			reviewMutation.mutate({
				result,
				reason: result === "again" ? repeatReason : undefined
			})
		},
		[closeMobileKeyboard, current, isMobile, repeatReason, reviewMutation]
	)

	const handleReveal = useCallback(() => {
		closeMobileKeyboard()
		setShowAnswer(true)
	}, [closeMobileKeyboard])

	const handleHint = useCallback(() => {
		if (!cardText) {
			return
		}

		const nextHintLevel = hintLevel + 1
		setHintLevel(nextHintLevel)

		const nextPrimaryHint = buildProgressiveHint(cardText.answer, nextHintLevel)
		if (nextPrimaryHint) {
			setTypedAnswer(nextPrimaryHint)
		} else if (nextHintLevel === 1) {
			setTypedAnswer("")
		}

		if (dualModeActive && secondaryTargetEntry) {
			const nextSecondaryHint = buildProgressiveHint(
				secondaryTargetEntry.text,
				nextHintLevel
			)
			if (nextSecondaryHint) {
				setReverseTypedAnswer(nextSecondaryHint)
			} else if (nextHintLevel === 1) {
				setReverseTypedAnswer("")
			}
		}
	}, [cardText, dualModeActive, hintLevel, secondaryTargetEntry])

	const withShortcut = useCallback(
		(label: string, shortcut: string) =>
			shortcutsOpen ? `${label} (${shortcut})` : label,
		[shortcutsOpen]
	)

	const openEditDialog = useCallback(() => {
		if (!current) {
			return
		}

		setEditDraft({
			type: current.card.type,
			lang1Text: current.card.lang1Text,
			lang2Text: current.card.lang2Text,
			lang3Text: current.card.lang3Text ?? "",
			categoryId: current.card.categoryId,
			subcategories: current.card.subcategories ?? [],
			status: current.card.status,
			tagsText: current.card.tags.join(", "),
			notes: current.card.notes ?? "",
			variantLabel: current.card.variantLabel ?? "",
			hint: current.card.hint ?? "",
			explanation: current.card.explanation ?? "",
			audioLang1: current.card.audioLang1 ?? "",
			audioLang2: current.card.audioLang2 ?? "",
			audioLang3: current.card.audioLang3 ?? ""
		})
		setEditOpen(true)
	}, [current])

	useEffect(() => {
		const onKeyDown = (event: KeyboardEvent) => {
			if (!current) {
				return
			}

			const target = event.target as HTMLElement | null
			const isTypingField = Boolean(
				target &&
				(target.tagName === "INPUT" ||
					target.tagName === "TEXTAREA" ||
					target.isContentEditable)
			)

			if (variantPracticeActive) {
				if (event.key === "Enter") {
					event.preventDefault()
					if (!variantChecked && variantInput.trim()) {
						checkVariant()
					} else if (variantChecked) {
						nextVariant()
					}
				}
				return
			}

			if (!showAnswer && (event.key === "Enter" || event.key === "Escape")) {
				event.preventDefault()
				handleReveal()
				return
			}

			if (isTypingField) {
				return
			}

			if (
				!showAnswer &&
				(event.key === " " || event.key.toLowerCase() === "r")
			) {
				event.preventDefault()
				handleReveal()
				return
			}

			if (!showAnswer && event.key.toLowerCase() === "h") {
				event.preventDefault()
				handleHint()
				return
			}

			if (!showAnswer) {
				return
			}

			if (event.key === "1") {
				event.preventDefault()
				handleReview("again")
			} else if (event.key === "2") {
				event.preventDefault()
				handleReview("hard")
			} else if (event.key === "3") {
				event.preventDefault()
				handleReview("good")
			} else if (event.key === "4" || event.key === "Enter") {
				event.preventDefault()
				handleReview("easy")
			} else if (event.key === "5") {
				event.preventDefault()
				setRepeatReason("noIdea")
			} else if (event.key === "6") {
				event.preventDefault()
				setRepeatReason("confused")
			} else if (event.key === "7") {
				event.preventDefault()
				setRepeatReason("typedWrong")
			}
		}

		window.addEventListener("keydown", onKeyDown)
		return () => window.removeEventListener("keydown", onKeyDown)
	}, [
		checkVariant,
		closeMobileKeyboard,
		current,
		handleHint,
		handleReveal,
		handleReview,
		nextVariant,
		showAnswer,
		variantChecked,
		variantInput,
		variantPracticeActive,
		setRepeatReason
	])

	return (
		<Stack
			spacing={{ xs: 1.2, md: 2.5 }}
			sx={{
				width: "100%",
				maxWidth: { md: 1120, xl: 1200 },
				mx: "auto",
				minHeight: isMobile && focusMode ? "100dvh" : undefined,
				maxHeight: isMobile && focusMode ? "100dvh" : undefined,
				overflowY: isMobile && focusMode ? "hidden" : undefined,
				pb:
					isMobile && focusMode
						? `calc(${mobileKeyboardInset}px + env(safe-area-inset-bottom, 0px) + 10px)`
						: undefined,
				scrollPaddingBottom:
					isMobile && focusMode
						? `calc(${mobileKeyboardInset}px + env(safe-area-inset-bottom, 0px) + 14px)`
						: undefined
			}}
		>
			{current && !isMobile ? (
				<SectionCard
					sx={{
						p: { xs: focusMode ? 1 : 1.2, md: 2.2 },
						background: (t) =>
							focusMode
								? `linear-gradient(135deg, ${t.palette.background.default} 0%, ${alpha(t.palette.background.paper, 0.92)} 100%)`
								: `linear-gradient(135deg, ${alpha(t.palette.primary.main, 0.08)} 0%, ${alpha(t.palette.primary.light, 0.08)} 48%, ${alpha(t.palette.primary.main, 0.04)} 100%)`,
						border: (t) => `1px solid ${t.palette.divider}`
					}}
				>
					<Stack
						direction={{ xs: "column", sm: "row" }}
						justifyContent='space-between'
						alignItems={{ xs: "stretch", sm: "center" }}
						spacing={1}
					>
						{!focusMode ? (
							<Box>
								<Typography variant='h4' fontWeight={800}>
									Sesion de estudio
								</Typography>
								<Typography color='text.secondary'>
									Practica activa con repeticion espaciada. Atajos: espacio para
									mostrar, 1-4 para calificar.
								</Typography>
							</Box>
						) : null}
						{!(isMobile && focusMode) ? (
							<Button
								variant={focusMode ? "contained" : "outlined"}
								sx={{ width: { xs: "100%", sm: "auto" } }}
								onClick={() => setFocusMode((prev) => !prev)}
							>
								{focusMode ? "Salir play" : "Play"}
							</Button>
						) : null}
					</Stack>
				</SectionCard>
			) : null}

			{sessionQuery.isLoading ? (
				<SectionCard sx={{ p: 4 }}>
					<Stack direction='row' spacing={1.5} alignItems='center'>
						<CircularProgress size={20} />
						<Typography>Cargando sesion diaria...</Typography>
					</Stack>
				</SectionCard>
			) : null}

			{sessionQuery.isError ? (
				<Alert severity='error'>
					No se pudo iniciar la sesion. Revisa que la API este levantada.
				</Alert>
			) : null}

			{reviewMutation.isError ? (
				<Alert severity='error'>
					No se pudo guardar la respuesta. Intenta de nuevo.
				</Alert>
			) : null}

			{sessionQuery.data && !focusMode ? (
				<SectionCard
					sx={{
						p: { xs: 2, md: 2.5 },
						border: (t) => `1px solid ${t.palette.divider}`
					}}
				>
					<Box
						sx={{
							display: "grid",
							gridTemplateColumns: {
								xs: "1fr 1fr",
								md: "repeat(4, minmax(0, 1fr))"
							},
							gap: 1.25
						}}
					>
						<MetricCard title='Pendientes' value={cardsLeft} tone='primary' />
						<MetricCard
							title='Completadas'
							value={completedCount}
							tone='success'
						/>
						<MetricCard
							title='Orden'
							value={sessionQuery.data.settings.studyOrder}
							tone='warning'
						/>
						<MetricCard
							title='Direccion'
							value={cardText?.label ?? "-"}
							tone='primary'
						/>
					</Box>
				</SectionCard>
			) : null}

			{!sessionQuery.isLoading && !sessionQuery.isError && !current ? (
				<SectionCard
					sx={{ p: 4, border: (t) => `1px dashed ${t.palette.divider}` }}
				>
					<Typography variant='h6' fontWeight={700}>
						No hay tarjetas pendientes hoy
					</Typography>
					<Typography color='text.secondary' sx={{ mt: 0.5 }}>
						Cuando haya tarjetas due o nuevas, apareceran aqui.
					</Typography>
					{sessionQuery.data?.replayTodayQueue.length ? (
						<Button
							variant='contained'
							sx={{ mt: 2 }}
							onClick={() => {
								setQueue(sessionQuery.data?.replayTodayQueue ?? [])
								setInitialQueueLength(
									sessionQuery.data?.replayTodayQueue.length ?? 0
								)
								setShowAnswer(false)
								setTypedAnswer("")
							}}
						>
							Repasar de nuevo las de hoy (
							{sessionQuery.data.replayTodayQueue.length})
						</Button>
					) : null}
				</SectionCard>
			) : null}

			{current && cardText ? (
				<SectionCard
					sx={{
						p: { xs: 1.2, md: 3 },
						border: (t) => `1px solid ${t.palette.divider}`,
						minHeight:
							isMobile && focusMode
								? `calc(100dvh - ${Math.max(80, 90 + mobileKeyboardInset)}px)`
								: undefined
					}}
				>
					<Stack spacing={2.2}>
						<Stack
							direction='row'
							spacing={1}
							justifyContent='space-between'
							alignItems='center'
							useFlexGap
							flexWrap='wrap'
						>
							<Stack
								direction='row'
								spacing={1}
								useFlexGap
								flexWrap='wrap'
								sx={{ flex: 1 }}
							>
								{isMobile ? (
									<Tooltip
										arrow
										enterTouchDelay={0}
										leaveTouchDelay={2600}
										title={
											<Stack spacing={0.45} sx={{ py: 0.3 }}>
												<Typography
													variant='caption'
													sx={{ fontWeight: 700 }}
												>{`Tipo: ${current.card.type}`}</Typography>
												<Typography
													variant='caption'
													sx={{ fontWeight: 700 }}
												>{`Estado: ${current.card.status}`}</Typography>
												<Typography
													variant='caption'
													sx={{ fontWeight: 700 }}
												>{`Direccion: ${cardText.label}`}</Typography>
											</Stack>
										}
									>
										<IconButton
											size='small'
											aria-label='Ver tags de la tarjeta'
											sx={{
												border: (t) => `1px solid ${t.palette.divider}`,
												bgcolor: "background.paper"
											}}
										>
											<Typography variant='body2' sx={{ lineHeight: 1 }}>
												ⓘ
											</Typography>
										</IconButton>
									</Tooltip>
								) : (
									<>
										<Chip label={current.card.type} size='small' />
										<Chip label={current.card.status} size='small' />
										<Chip
											label={cardText.label}
											size='small'
											sx={{
												maxWidth: { xs: "100%", sm: 360 },
												"& .MuiChip-label": {
													overflow: "hidden",
													textOverflow: "ellipsis"
												}
											}}
										/>
									</>
								)}
							</Stack>
							<Stack direction='row' spacing={1} alignItems='center'>
								<Stack
									direction='row'
									alignItems='center'
									spacing={0.5}
									sx={{ mt: 1 }}
								>
									<Typography variant='body2' fontWeight={700}>
										Atajos
									</Typography>
									<Tooltip
										title={
											<Stack spacing={0.35} sx={{ p: 0.5, maxWidth: 260 }}>
												<Typography variant='body2'>
													Enter o Esc: comprueba y revela
												</Typography>
												<Typography variant='body2'>
													Espacio o R: revela
												</Typography>
												<Typography variant='body2'>H: da pista</Typography>
												<Typography variant='body2'>
													1 repetir · 2 difícil · 3 bien · 4 fácil
												</Typography>
												<Typography variant='body2'>
													5 no idea · 6 confundido · 7 la escribí mal
												</Typography>
												<Typography variant='body2'>
													Enter con respuesta visible: envía fácil
												</Typography>
											</Stack>
										}
										arrow
									>
										<IconButton size='small' color='info'>
											<IconInfoCircle fontSize='small' />
										</IconButton>
									</Tooltip>
								</Stack>

								{current.card.type === "word" ? (
									<AddToWordListButton
										cardId={current.card.id}
										size='small'
										variant='outlined'
									/>
								) : null}
								<IconButton
									size='small'
									aria-label='Editar tarjeta'
									onClick={openEditDialog}
									sx={{
										border: (t) => `1px solid ${t.palette.divider}`,
										bgcolor: "background.paper"
									}}
								>
									<Typography variant='body1' sx={{ lineHeight: 1 }}>
										✎
									</Typography>
								</IconButton>
							</Stack>
						</Stack>

						{!focusMode ? (
							<Stack direction={{ xs: "column", md: "row" }} spacing={1.2}>
								<TextField
									label='De idioma'
									select
									size='small'
									value={fromLanguageCode}
									onChange={(event) => {
										const nextFrom = event.target.value
										setFromLanguageCode(nextFrom)
										if (toLanguageCode === nextFrom) {
											setToLanguageCode(
												getNextDistinctCode(availableCodes, nextFrom)
											)
										}
									}}
									sx={{
										minWidth: { xs: 0, md: 220 },
										width: { xs: "100%", md: "auto" }
									}}
								>
									{availableCodes.map((code) => {
										const meta = getLanguageMeta(code)
										return (
											<MenuItem
												key={`from-${code}`}
												value={code}
											>{`${meta.flag} ${meta.label}`}</MenuItem>
										)
									})}
								</TextField>

								<TextField
									label='A idioma'
									select
									size='small'
									value={toLanguageCode}
									onChange={(event) => setToLanguageCode(event.target.value)}
									sx={{
										minWidth: { xs: 0, md: 220 },
										width: { xs: "100%", md: "auto" }
									}}
								>
									{availableCodes
										.filter((code) => code !== fromLanguageCode)
										.map((code) => {
											const meta = getLanguageMeta(code)
											return (
												<MenuItem
													key={`to-${code}`}
													value={code}
												>{`${meta.flag} ${meta.label}`}</MenuItem>
											)
										})}
								</TextField>

								<Button
									variant={bidirectionalMode ? "contained" : "outlined"}
									onClick={() => {
										setBidirectionalMode((prev) => !prev)
										setShowAnswer(false)
										setTypedAnswer("")
										setReverseTypedAnswer("")
									}}
									sx={{ minWidth: { xs: 0, md: 190 } }}
								>
									{bidirectionalMode
										? "Modo dos idiomas: activado"
										: "Modo dos idiomas"}
								</Button>

								<Button
									variant={voiceMode ? "contained" : "outlined"}
									onClick={() => setVoiceMode((prev) => !prev)}
									sx={{ minWidth: { xs: 0, md: 140 } }}
								>
									{voiceMode ? "Modo voz: activado" : "Modo voz"}
								</Button>
							</Stack>
						) : null}

						{!focusMode && bidirectionalMode && !dualModeActive ? (
							<Alert severity='warning' sx={{ py: 0.2 }}>
								Esta tarjeta no tiene un tercer idioma relleno, asi que se
								comprueba solo el idioma principal.
							</Alert>
						) : null}

						{!showAnswer ? (
							<Stack spacing={1.1}>
								{hintLevel > 0 && primaryHintCharactersText ? (
									<Alert severity='info' sx={{ py: 0.2 }}>
										{`${getLanguageMeta(cardText.toCode).label}: ${primaryHintCharactersText}...`}
									</Alert>
								) : null}

								<TextField
									label={`Escribe ${getLanguageMeta(cardText.toCode).label}`}
									inputRef={primaryAnswerInputRef}
									value={typedAnswer}
									onChange={(event) => setTypedAnswer(event.target.value)}
									placeholder='Escribe antes de revelar'
									fullWidth
									size={isMobile ? "small" : "medium"}
									InputProps={
										voiceMode && primaryTargetAudioUrl
											? {
													endAdornment: (
														<InputAdornment position='end'>
															<IconButton
																size='small'
																onClick={() =>
																	playAudioUrl(primaryTargetAudioUrl)
																}
															>
																<Typography variant='body2'>🔊</Typography>
															</IconButton>
														</InputAdornment>
													)
												}
											: undefined
									}
								/>
								{bidirectionalMode ? (
									<>
										{hintLevel > 0 && secondaryHintCharactersText ? (
											<Alert severity='info' sx={{ py: 0.2 }}>
												{`${getLanguageMeta(secondaryTargetEntry?.code ?? cardText.fromCode).label}: ${secondaryHintCharactersText}...`}
											</Alert>
										) : null}
										<TextField
											label={`Escribe ${getLanguageMeta(secondaryTargetEntry?.code ?? cardText.fromCode).label}`}
											value={reverseTypedAnswer}
											onChange={(event) =>
												setReverseTypedAnswer(event.target.value)
											}
											placeholder='Segundo idioma objetivo'
											fullWidth
											size={isMobile ? "small" : "medium"}
											disabled={!dualModeActive}
											InputProps={
												voiceMode && secondaryTargetAudioUrl
													? {
															endAdornment: (
																<InputAdornment position='end'>
																	<IconButton
																		size='small'
																		onClick={() =>
																			playAudioUrl(secondaryTargetAudioUrl)
																		}
																	>
																		<Typography variant='body2'>🔊</Typography>
																	</IconButton>
																</InputAdornment>
															)
														}
													: undefined
											}
										/>
									</>
								) : null}
							</Stack>
						) : null}

						<Paper
							elevation={0}
							sx={{
								p: { xs: 2, md: 2.4 },
								bgcolor: "background.paper",
								border: (t) => `1px solid ${t.palette.divider}`
							}}
						>
							<Stack
								direction='row'
								justifyContent='space-between'
								alignItems='center'
							>
								<Typography
									variant='overline'
									color='text.secondary'
									sx={{ letterSpacing: 1.2 }}
								>
									Pregunta
								</Typography>
								{!showAnswer ? (
									<Button
										variant='outlined'
										size='small'
										onClick={handleHint}
										sx={{
											minWidth: 118,
											fontWeight: 700,
											letterSpacing: 0.2,
											color: (t) => t.palette.info.dark,
											bgcolor: (t) => alpha(t.palette.info.main, 0.1),
											border: (t) =>
												`1px solid ${alpha(t.palette.info.main, 0.35)}`,
											borderRadius: 2.5,
											"&:hover": {
												bgcolor: (t) => alpha(t.palette.info.main, 0.2),
												borderColor: (t) => alpha(t.palette.info.main, 0.6)
											}
										}}
										aria-label='Pista'
									>
										{withShortcut("Pista", "H")}
									</Button>
								) : null}
							</Stack>
							<Typography
								variant='h3'
								fontWeight={800}
								sx={{
									mt: 0.5,
									minHeight: 56,
									fontSize: { xs: "2rem", md: "2.6rem" },
									lineHeight: 1.12,
									wordBreak: "break-word"
								}}
							>
								{cardText.prompt}
							</Typography>

							{current.card.hint ? (
								<Typography color='text.secondary' sx={{ mt: 1.25 }}>
									Ayuda: {current.card.hint}
								</Typography>
							) : null}
						</Paper>

						{showAnswer ? (
							<Paper
								elevation={0}
								sx={{
									p: { xs: 2, md: 2.4 },
									bgcolor: (t) => alpha(t.palette.warning.main, 0.14),
									border: (t) =>
										`1px solid ${alpha(t.palette.warning.main, 0.3)}`
								}}
							>
								<Stack
									direction='row'
									justifyContent='space-between'
									alignItems='center'
								>
									<Typography
										variant='overline'
										color='text.secondary'
										sx={{ letterSpacing: 1.2 }}
									>
										Respuesta
									</Typography>
									<Typography
										variant='body2'
										sx={{ lineHeight: 1 }}
										aria-label='warning'
									>
										⚠️
									</Typography>
								</Stack>
								<Typography
									variant='h4'
									fontWeight={700}
									sx={{
										mt: 0.5,
										mb: 2,
										fontSize: { xs: "1.9rem", md: "2.2rem" },
										lineHeight: 1.15,
										wordBreak: "break-word"
									}}
								>
									{cardText.answer}
								</Typography>

								{dualModeActive && secondaryTargetEntry ? (
									<Typography variant='body1' fontWeight={600} sx={{ mb: 2 }}>
										{`Segundo idioma (${getLanguageMeta(secondaryTargetEntry.code).label}): ${secondaryTargetEntry.text}`}
									</Typography>
								) : null}

								<Stack spacing={1.5} sx={{ mb: 2 }}>
									<Box>
										<Typography variant='subtitle2' color='text.secondary' sx={{ fontWeight: 700 }}>
											Tu respuesta ({getLanguageMeta(cardText.toCode).label}):
										</Typography>
										<Typography variant='body1' sx={{ fontFamily: 'monospace', bgcolor: 'background.paper', p: 1, borderRadius: 1, border: '1px solid', borderColor: 'divider', wordBreak: 'break-word', mt: 0.5 }}>
											{typedAnswer.trim() ? typedAnswer : <span style={{ fontStyle: 'italic', color: 'gray' }}>No escribiste nada</span>}
										</Typography>
									</Box>
									<Box>
										<Typography variant='subtitle2' color='text.secondary' sx={{ fontWeight: 700 }}>
											Comparación inteligente ({getLanguageMeta(cardText.toCode).label}):
										</Typography>
										<Box sx={{ mt: 0.5 }}>
											<VisualDiff typed={typedAnswer} expected={cardText.answer} />
										</Box>
									</Box>

									{dualModeActive && secondaryTargetEntry ? (
										<>
											<Box sx={{ mt: 1 }}>
												<Typography variant='subtitle2' color='text.secondary' sx={{ fontWeight: 700 }}>
													Tu respuesta ({getLanguageMeta(secondaryTargetEntry.code).label}):
												</Typography>
												<Typography variant='body1' sx={{ fontFamily: 'monospace', bgcolor: 'background.paper', p: 1, borderRadius: 1, border: '1px solid', borderColor: 'divider', wordBreak: 'break-word', mt: 0.5 }}>
													{reverseTypedAnswer.trim() ? reverseTypedAnswer : <span style={{ fontStyle: 'italic', color: 'gray' }}>No escribiste nada</span>}
												</Typography>
											</Box>
											<Box>
												<Typography variant='subtitle2' color='text.secondary' sx={{ fontWeight: 700 }}>
													Comparación inteligente ({getLanguageMeta(secondaryTargetEntry.code).label}):
												</Typography>
												<Box sx={{ mt: 0.5 }}>
													<VisualDiff typed={reverseTypedAnswer} expected={secondaryTargetEntry.text} />
												</Box>
											</Box>
										</>
									) : null}
								</Stack>

								{current.card.explanation ? (
									<Paper
										elevation={0}
										sx={{
											p: 1.5,
											mb: 1.4,
											bgcolor: (t) => alpha(t.palette.warning.main, 0.11)
										}}
									>
										<Typography
											variant='subtitle2'
											color='text.secondary'
											sx={{ mb: 0.5 }}
										>
											Explicacion
										</Typography>
										<Typography variant='body2'>
											{current.card.explanation}
										</Typography>
									</Paper>
								) : null}

								{linkedVariantItems.length ? (
									<Paper
										elevation={0}
										sx={{
											p: 1.5,
											mb: 1.8,
											bgcolor: (t) => alpha(t.palette.primary.main, 0.08)
										}}
									>
										<Stack spacing={1.1}>
											<Stack
												direction='row'
												spacing={1}
												alignItems='center'
												useFlexGap
												flexWrap='wrap'
											>
												<Typography variant='subtitle2' color='text.secondary'>
													Variantes vinculadas ({linkedVariantItems.length})
												</Typography>
												{!variantPracticeActive ? (
													<Button
														size='small'
														variant='outlined'
														onClick={startVariantPractice}
													>
														Practicar variantes
													</Button>
												) : null}
											</Stack>

											{!variantPracticeActive ? (
												<Typography variant='body2'>
													{linkedVariantItems
														.map((item) => item.label)
														.join(", ")}
												</Typography>
											) : null}

											{variantPracticeActive &&
											!variantDone &&
											currentVariant ? (
												<Stack spacing={1}>
													<Typography variant='body2' fontWeight={700}>
														Variante {variantIndex + 1} de {variantOrder.length}
													</Typography>
													<Typography variant='body2' color='text.secondary'>
														Traduce esta variante: {currentVariant.label}
													</Typography>

													<TextField
														size='small'
														value={variantInput}
														onChange={(event) =>
															setVariantInput(event.target.value)
														}
														placeholder='Escribe su traduccion'
													/>

													{variantChecked ? (
														<Alert
															severity={variantResult ? "success" : "warning"}
														>
															{variantResult
																? "Correcta."
																: `Incorrecta. Respuesta esperada: ${currentVariant.answer}`}
														</Alert>
													) : null}

													<Stack
														direction={{ xs: "column", sm: "row" }}
														spacing={1}
													>
														<Button
															variant='outlined'
															onClick={checkVariant}
															disabled={variantChecked || !variantInput.trim()}
														>
															Comprobar variante
														</Button>
														<Button
															variant='contained'
															onClick={nextVariant}
															disabled={!variantChecked}
														>
															Siguiente variante
														</Button>
													</Stack>
												</Stack>
											) : null}

											{variantDone ? (
												<Alert severity='success'>
													Practica de variantes completada:{" "}
													{variantCorrectCount} / {variantOrder.length}
												</Alert>
											) : null}
										</Stack>
									</Paper>
								) : null}

								<Paper
									elevation={0}
									sx={{ p: 1.5, mb: 2, bgcolor: (t) => t.palette.action.hover }}
								>
									<Stack spacing={0.8}>
										{languageEntries.map((entry) => {
											const meta = getLanguageMeta(entry.code)
											const code = entry.code.toLowerCase()
											const labelColor =
												code === "es"
													? "#C62828"
													: code === "en"
														? "#1565C0"
														: code === "de"
															? "#2E7D32"
															: "text.secondary"

											return (
												<Box
													key={`answer-${entry.slot}`}
													sx={{
														display: "grid",
														gridTemplateColumns: {
															xs: "minmax(116px, auto) 1fr",
															sm: "minmax(156px, auto) 1fr"
														},
														gap: 1,
														alignItems: "center"
													}}
												>
													<Typography
														variant='body2'
														sx={{
															fontWeight: 700,
															color: labelColor,
															whiteSpace: "nowrap"
														}}
													>
														{`${meta.flag} ${slotLabels[entry.slot]}`}
													</Typography>
													<Typography
														variant='body2'
														sx={{ textAlign: "left", wordBreak: "break-word" }}
													>
														{entry.text.trim() || "-"}
													</Typography>
												</Box>
											)
										})}
									</Stack>
								</Paper>

								<Paper
									elevation={0}
									sx={{
										p: 1.5,
										mb: 2,
										bgcolor: (t) => alpha(t.palette.primary.main, 0.04)
									}}
								>
									<Stack spacing={1}>
										<Typography
											variant='body2'
											color='text.secondary'
											sx={{ minWidth: { xs: 0, md: 220 } }}
										>
											¿Que ha pasado?
										</Typography>
										<ToggleButtonGroup
											value={repeatReason}
											exclusive
											onChange={(_event, value: ReviewReason | null) => {
												if (value) {
													setRepeatReason(value)
												}
											}}
											sx={{
												width: "100%",
												display: "grid",
												gridTemplateColumns: {
													xs: "1fr",
													sm: "repeat(3, minmax(0, 1fr))"
												},
												gap: 0.8,
												"& .MuiToggleButton-root": {
													border: (t) =>
														`1px solid ${t.palette.divider} !important`,
													bgcolor: "background.paper",
													color: "text.primary",
													borderRadius: 1.4,
													textTransform: "none",
													px: 1,
													fontWeight: 600
												},
												"& .MuiToggleButton-root:hover": {
													bgcolor: "action.hover"
												},
												"& .MuiToggleButton-root.Mui-selected": {
													bgcolor: "primary.main",
													color: "primary.contrastText",
													borderColor: (t) =>
														`${t.palette.primary.main} !important`
												},
												"& .MuiToggleButton-root.Mui-selected:hover": {
													bgcolor: "primary.dark"
												}
											}}
										>
											{reviewReasonOptions.map((option) => {
												let shortcut = ""
												if (option.value === "noIdea") shortcut = "5"
												else if (option.value === "confused") shortcut = "6"
												else if (option.value === "typedWrong") shortcut = "7"
												
												return (
													<ToggleButton
														key={`reason-${option.value}`}
														value={option.value}
													>
														{withShortcut(option.label, shortcut)}
													</ToggleButton>
												)
											})}
										</ToggleButtonGroup>
									</Stack>
								</Paper>

								<Box
									sx={{
										display: "grid",
										gridTemplateColumns: {
											xs: "1fr 1fr",
											md: "repeat(4, minmax(0, 1fr))"
										},
										gap: 1.2
									}}
								>
									<Button
										variant='contained'
										disabled={reviewMutation.isPending}
										onClick={() => handleReview("again")}
										sx={{
											minHeight: 44,
											fontWeight: 700,
											bgcolor: "error.main",
											"&:hover": { bgcolor: "error.dark" }
										}}
									>
										{withShortcut("Repetir", "1")}
									</Button>
									<Button
										variant='contained'
										disabled={reviewMutation.isPending}
										onClick={() => handleReview("hard")}
										sx={{
											minHeight: 44,
											fontWeight: 700,
											bgcolor: "warning.main",
											"&:hover": { bgcolor: "warning.dark" }
										}}
									>
										{withShortcut("Difícil", "2")}
									</Button>
									<Button
										variant='contained'
										disabled={reviewMutation.isPending}
										onClick={() => handleReview("good")}
										sx={{
											minHeight: 44,
											fontWeight: 700,
											bgcolor: "primary.main",
											"&:hover": { bgcolor: "primary.dark" }
										}}
									>
										{withShortcut("Bien", "3")}
									</Button>
									<Button
										variant='contained'
										disabled={reviewMutation.isPending}
										onClick={() => handleReview("easy")}
										sx={{
											minHeight: 44,
											fontWeight: 700,
											bgcolor: "success.main",
											"&:hover": { bgcolor: "success.dark" }
										}}
									>
										{withShortcut("Me lo sé", "4 / Enter")}
									</Button>
								</Box>
							</Paper>
						) : (
							<Stack direction={{ xs: "column", sm: "row" }} spacing={1.2}>
								<Button
									variant='contained'
									size='large'
									sx={{
										width: { xs: "100%", sm: "fit-content" },
										minHeight: 46,
										fontWeight: 700
									}}
									disabled={
										!typedAnswer.trim() ||
										(dualModeActive && !reverseTypedAnswer.trim())
									}
									onClick={() => {
										closeMobileKeyboard()
										setShowAnswer(true)
									}}
								>
									{withShortcut("Comprobar", "Enter")}
								</Button>
								<Button
									variant='outlined'
									size='large'
									sx={{
										width: { xs: "100%", sm: "fit-content" },
										minHeight: 46,
										fontWeight: 700
									}}
									onClick={handleReveal}
								>
									{withShortcut("Revelar", "Esc / R / Espacio")}
								</Button>
							</Stack>
						)}
					</Stack>
				</SectionCard>
			) : null}

			{!isMobile ? (
				<>
					<Button
						onClick={() => setShortcutsOpen((prev) => !prev)}
						sx={{
							position: "fixed",
							right: 20,
							bottom: 20,
							zIndex: 1300,
							minWidth: 108,
							height: 44,
							px: 1.6,
							borderRadius: 999,
							fontWeight: 800,
							textTransform: "none",
							color: (t) =>
								shortcutsOpen ? t.palette.common.white : t.palette.text.primary,
							bgcolor: (t) =>
								shortcutsOpen
									? alpha(t.palette.info.main, 0.96)
									: alpha(t.palette.background.paper, 0.96),
							border: (t) =>
								`1px solid ${
									shortcutsOpen
										? alpha(t.palette.info.dark, 0.9)
										: alpha(t.palette.divider, 0.95)
								}`,
							boxShadow: (t) =>
								shortcutsOpen
									? `0 10px 24px ${alpha(t.palette.info.main, 0.34)}`
									: `0 10px 24px ${alpha(t.palette.common.black, 0.15)}`,
							"&:hover": {
								bgcolor: (t) =>
									shortcutsOpen
										? alpha(t.palette.info.dark, 0.96)
										: alpha(t.palette.background.paper, 1)
							}
						}}
						aria-label={
							shortcutsOpen
								? "Ocultar atajos en botones"
								: "Mostrar atajos en botones"
						}
					>
						{shortcutsOpen ? "Ayuda: activada" : "Ayuda"}
					</Button>
				</>
			) : null}

			<Dialog
				open={editOpen}
				onClose={() => setEditOpen(false)}
				fullWidth
				maxWidth='sm'
			>
				<DialogTitle>Editar tarjeta actual</DialogTitle>
				<DialogContent>
					<Stack spacing={1.5} sx={{ mt: 1 }}>
						<TextField
							label='Tipo'
							select
							value={editDraft?.type ?? "word"}
							onChange={(event) =>
								setEditDraft((prev) =>
									prev
										? {
												...prev,
												type: cardTypeSchema.parse(event.target.value)
											}
										: prev
								)
							}
							fullWidth
						>
							<MenuItem value='word'>Palabra</MenuItem>
							<MenuItem value='phrase'>Frase</MenuItem>
						</TextField>

						<TextField
							label='Idioma 1'
							value={editDraft?.lang1Text ?? ""}
							onChange={(event) =>
								setEditDraft((prev) =>
									prev ? { ...prev, lang1Text: event.target.value } : prev
								)
							}
							fullWidth
						/>
						<TextField
							label='Idioma 2'
							value={editDraft?.lang2Text ?? ""}
							onChange={(event) =>
								setEditDraft((prev) =>
									prev ? { ...prev, lang2Text: event.target.value } : prev
								)
							}
							fullWidth
						/>
						<TextField
							label='Idioma 3'
							value={editDraft?.lang3Text ?? ""}
							onChange={(event) =>
								setEditDraft((prev) =>
									prev ? { ...prev, lang3Text: event.target.value } : prev
								)
							}
							fullWidth
						/>

						<Paper
							elevation={0}
							sx={{
								p: 1.2,
								bgcolor: (t) => alpha(t.palette.primary.main, 0.05),
								border: (t) => `1px solid ${t.palette.divider}`
							}}
						>
							<Stack spacing={1}>
								<Typography variant='subtitle2' color='text.secondary'>
									Sonidos por idioma
								</Typography>

								{(["lang1", "lang2", "lang3"] as AudioSlot[]).map((slot) => {
									const hasAudio = Boolean(getDraftAudioBySlot(editDraft, slot))
									const isRecording = recordingSlot === slot
									const meta = getLanguageMeta(
										current?.card[
											`${slot}Code` as "lang1Code" | "lang2Code" | "lang3Code"
										] ?? "es"
									)

									return (
										<Stack
											key={`audio-${slot}`}
											direction={{ xs: "column", sm: "row" }}
											spacing={0.8}
											alignItems={{ xs: "stretch", sm: "center" }}
										>
											<Typography
												variant='body2'
												sx={{ minWidth: { sm: 140 } }}
											>
												{slotLabels[slot]} {meta.flag}
											</Typography>

											<Button
												size='small'
												variant={isRecording ? "contained" : "outlined"}
												color={isRecording ? "error" : "primary"}
												onClick={() => {
													if (isRecording) {
														stopRecording()
													} else {
														void startRecording(slot)
													}
												}}
											>
												{isRecording ? "Detener" : "Grabar"}
											</Button>

											<Button component='label' size='small' variant='outlined'>
												Subir
												<input
													type='file'
													accept='audio/*'
													hidden
													onChange={(event) =>
														onAudioFileSelected(
															slot,
															event.target.files?.[0] ?? null
														)
													}
												/>
											</Button>

											<Button
												size='small'
												variant='outlined'
												disabled={!hasAudio}
												onClick={() =>
													playAudioUrl(getDraftAudioBySlot(editDraft, slot))
												}
											>
												Probar
											</Button>

											<Button
												size='small'
												color='error'
												variant='outlined'
												disabled={!hasAudio}
												onClick={() => setDraftAudioBySlot(slot, "")}
											>
												Borrar
											</Button>
										</Stack>
									)
								})}
							</Stack>
						</Paper>

						<TextField
							label='Categoria'
							select
							value={editDraft?.categoryId ?? ""}
							onChange={(event) =>
								setEditDraft((prev) =>
									prev ? { ...prev, categoryId: event.target.value } : prev
								)
							}
							fullWidth
						>
							{editCategories.map((category) => (
								<MenuItem
									key={`edit-category-${category.id}`}
									value={category.id}
								>
									{category.name}
								</MenuItem>
							))}
						</TextField>

						<Autocomplete
							multiple
							freeSolo
							options={allSubcategoryOptions}
							value={editDraft?.subcategories ?? []}
							onChange={(_event, values) => {
								const normalized = Array.from(
									new Set(values.map((value) => value.trim()).filter(Boolean))
								)
								setEditDraft((prev) =>
									prev ? { ...prev, subcategories: normalized } : prev
								)
							}}
							renderTags={(value, getTagProps) =>
								value.map((option, index) => (
									<Chip
										label={option}
										size='small'
										{...getTagProps({ index })}
										key={`${option}-${index}`}
									/>
								))
							}
							renderInput={(params) => (
								<TextField
									{...params}
									label='Subcategorias'
									placeholder='Escribe y pulsa Enter'
								/>
							)}
						/>

						<TextField
							label='Estado'
							select
							value={editDraft?.status ?? "new"}
							onChange={(event) =>
								setEditDraft((prev) =>
									prev
										? {
												...prev,
												status: cardStatusSchema.parse(event.target.value)
											}
										: prev
								)
							}
							fullWidth
						>
							<MenuItem value='new'>nuevo</MenuItem>
							<MenuItem value='learning'>aprendiendo</MenuItem>
							<MenuItem value='review'>revisión</MenuItem>
							<MenuItem value='mastered'>dominado</MenuItem>
						</TextField>

						<TextField
							label='Etiquetas (separadas por coma)'
							value={editDraft?.tagsText ?? ""}
							onChange={(event) =>
								setEditDraft((prev) =>
									prev ? { ...prev, tagsText: event.target.value } : prev
								)
							}
							fullWidth
						/>

						<TextField
							label='Notas'
							value={editDraft?.notes ?? ""}
							onChange={(event) =>
								setEditDraft((prev) =>
									prev ? { ...prev, notes: event.target.value } : prev
								)
							}
							multiline
							minRows={2}
							fullWidth
						/>

						<TextField
							label='Etiqueta de variante'
							value={editDraft?.variantLabel ?? ""}
							onChange={(event) =>
								setEditDraft((prev) =>
									prev ? { ...prev, variantLabel: event.target.value } : prev
								)
							}
							fullWidth
						/>

						<TextField
							label='Ayuda'
							value={editDraft?.hint ?? ""}
							onChange={(event) =>
								setEditDraft((prev) =>
									prev ? { ...prev, hint: event.target.value } : prev
								)
							}
							multiline
							minRows={2}
							fullWidth
						/>
						<TextField
							label='Explicacion'
							value={editDraft?.explanation ?? ""}
							onChange={(event) =>
								setEditDraft((prev) =>
									prev ? { ...prev, explanation: event.target.value } : prev
								)
							}
							multiline
							minRows={3}
							fullWidth
						/>
					</Stack>
				</DialogContent>
				<DialogActions>
					<Button
						onClick={() => {
							if (recordingSlot) {
								stopRecording()
							}
							setEditOpen(false)
						}}
					>
						Cancelar
					</Button>
					<Button
						variant='contained'
						disabled={
							editCardMutation.isPending ||
							!editDraft?.lang1Text.trim() ||
							!editDraft?.lang2Text.trim() ||
							!editDraft?.categoryId.trim()
						}
						onClick={async () => {
							if (!editDraft) {
								return
							}
							await editCardMutation.mutateAsync(editDraft)
						}}
					>
						Guardar cambios
					</Button>
				</DialogActions>
			</Dialog>
		</Stack>
	)
}
