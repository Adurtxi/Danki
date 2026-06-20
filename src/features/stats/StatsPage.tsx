import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Alert, Button, Stack, Typography } from "@mui/material";
import { useTheme } from "@mui/material/styles";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { fetchStatsDataset } from "@/shared/api/statsApi";
import { buildStatsModel } from "@/shared/lib/stats";
import { MetricCard } from "@/shared/ui/MetricCard";
import { SectionCard } from "@/shared/ui/SectionCard";

export function StatsPage() {
  const theme = useTheme();
  const [period, setPeriod] = useState<7 | 30>(7);

  const statsQuery = useQuery({
    queryKey: ["stats", "dataset"],
    queryFn: fetchStatsDataset,
  });

  const model = useMemo(() => {
    if (!statsQuery.data) {
      return null;
    }
    return buildStatsModel(statsQuery.data, period);
  }, [period, statsQuery.data]);

  const statusColorMap: Record<string, string> = {
    new: theme.palette.grey[500],
    learning: theme.palette.warning.main,
    review: theme.palette.primary.main,
    mastered: theme.palette.success.main,
  };

  const repeatReasonColorMap: Record<string, string> = {
    "La escribi mal": theme.palette.warning.main,
    "La confundi con otra": theme.palette.secondary.main,
    "No tenia ni idea": theme.palette.error.main,
    "Sin motivo": theme.palette.grey[500],
  };

  return (
    <Stack spacing={2.5}>
      <Stack direction="row" justifyContent="space-between" alignItems="center" useFlexGap flexWrap="wrap" gap={1}>
        <Typography variant="h5" fontWeight={700}>
          Estadisticas
        </Typography>
        <Stack direction="row" spacing={1}>
          <Button variant={period === 7 ? "contained" : "outlined"} onClick={() => setPeriod(7)}>
            7 dias
          </Button>
          <Button variant={period === 30 ? "contained" : "outlined"} onClick={() => setPeriod(30)}>
            30 dias
          </Button>
        </Stack>
      </Stack>

      {statsQuery.isError ? <Alert severity="error">No se pudieron cargar las estadisticas.</Alert> : null}

      {model ? (
        <Stack spacing={2.5}>
          <SectionCard>
            <Stack direction={{ xs: "column", md: "row" }} spacing={2}>
              <MetricCard title="Pendientes hoy" value={model.kpis.dueToday} tone="primary" />
              <MetricCard title="Revisadas hoy" value={model.kpis.reviewedToday} tone="success" />
              <MetricCard title="Nuevas hoy" value={model.kpis.newToday} tone="warning" />
              <MetricCard title={`Accuracy (${period}d)`} value={`${model.kpis.accuracy}%`} tone="error" />
            </Stack>
          </SectionCard>

          <SectionCard>
            <Typography variant="h6" sx={{ mb: 1.5 }}>
              Revisiones por dia
            </Typography>
            <ResponsiveContainer width="100%" height={280}>
              <BarChart data={model.reviewsByDay}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="day" />
                <YAxis allowDecimals={false} />
                <Tooltip />
                <Bar dataKey="total" fill={theme.palette.primary.main} radius={[5, 5, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </SectionCard>

          <Stack direction={{ xs: "column", lg: "row" }} spacing={2.5}>
            <SectionCard sx={{ flex: 1 }}>
              <Typography variant="h6" sx={{ mb: 1.5 }}>
                Distribucion por estado
              </Typography>
              <ResponsiveContainer width="100%" height={280}>
                <PieChart>
                  <Pie data={model.statusDistribution} dataKey="value" nameKey="status" outerRadius={95} label>
                    {model.statusDistribution.map((entry) => (
                      <Cell key={entry.status} fill={statusColorMap[entry.status] ?? theme.palette.text.disabled} />
                    ))}
                  </Pie>
                  <Tooltip />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            </SectionCard>

            <SectionCard sx={{ flex: 1.6 }}>
              <Typography variant="h6" sx={{ mb: 1.5 }}>
                Progreso por categoria
              </Typography>
              <ResponsiveContainer width="100%" height={280}>
                <BarChart data={model.progressByCategory} layout="vertical" margin={{ left: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                  <XAxis type="number" allowDecimals={false} />
                  <YAxis type="category" dataKey="category" width={120} />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="progressed" fill={theme.palette.primary.main} name="Progresadas" radius={[0, 5, 5, 0]} />
                  <Bar dataKey="mastered" fill={theme.palette.success.main} name="Dominadas" radius={[0, 5, 5, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </SectionCard>
          </Stack>

          <SectionCard>
            <Typography variant="h6" sx={{ mb: 1.5 }}>
              Motivos de repetir (again)
            </Typography>
            <ResponsiveContainer width="100%" height={280}>
              <BarChart data={model.repeatReasons}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="reason" interval={0} angle={-8} textAnchor="end" height={70} />
                <YAxis allowDecimals={false} />
                <Tooltip />
                <Bar dataKey="value" radius={[5, 5, 0, 0]}>
                  {model.repeatReasons.map((entry) => (
                    <Cell key={`reason-${entry.reason}`} fill={repeatReasonColorMap[entry.reason] ?? theme.palette.grey[500]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </SectionCard>
        </Stack>
      ) : null}
    </Stack>
  );
}
