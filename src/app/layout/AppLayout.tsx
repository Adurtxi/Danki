import { AppBar, Box, Button, Container, IconButton, Menu, MenuItem, Stack, Toolbar, Typography } from "@mui/material";
import { alpha, useTheme } from "@mui/material/styles";
import useMediaQuery from "@mui/material/useMediaQuery";
import { useEffect, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";

const navItems = [
  { label: "Dashboard", to: "/dashboard" },
  { label: "Estudio", to: "/study" },
  { label: "Categorias", to: "/categories" },
  { label: "Tarjetas", to: "/cards" },
  { label: "Listas", to: "/lists" },
  { label: "Importar", to: "/import" },
  { label: "Stats", to: "/stats" },
];

export function AppLayout() {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down("sm"));
  const navigate = useNavigate();
  const location = useLocation();
  const [menuAnchor, setMenuAnchor] = useState<HTMLElement | null>(null);
  const [studyFocusMode, setStudyFocusMode] = useState(false);
  const isStudyMobilePlay = isMobile && location.pathname.startsWith("/study") && studyFocusMode;

  useEffect(() => {
    const onFocusModeChange = (event: Event) => {
      const customEvent = event as CustomEvent<{ focusMode?: boolean }>;
      setStudyFocusMode(Boolean(customEvent.detail?.focusMode));
    };

    window.addEventListener("study-focus-mode-change", onFocusModeChange as EventListener);
    return () => window.removeEventListener("study-focus-mode-change", onFocusModeChange as EventListener);
  }, []);

  const showExitPlayInMenu = isMobile && location.pathname.startsWith("/study") && studyFocusMode;

  return (
    <Box sx={{ minHeight: "100vh", backgroundColor: "background.default" }}>
      <AppBar
        position="static"
        elevation={0}
        sx={{
          borderRadius: 0,
          backgroundColor: (t) => alpha(t.palette.primary.dark, 0.92),
          backdropFilter: "blur(8px)",
          borderBottom: (t) => `1px solid ${alpha(t.palette.common.white, 0.16)}`,
        }}
      >
        <Toolbar sx={{ minHeight: { xs: 58, md: 70 }, px: { xs: 1.25, md: 2.25 } }}>
          <Stack direction="row" alignItems="center" justifyContent="space-between" spacing={2} sx={{ width: "100%" }}>
            <Typography variant="h6" fontWeight={700}>
              Anki
            </Typography>

            {isMobile ? (
              <>
                <IconButton color="inherit" onClick={(event) => setMenuAnchor(event.currentTarget)} aria-label="menu">
                  <Typography variant="h5" sx={{ lineHeight: 1 }}>⋮</Typography>
                </IconButton>
                <Menu
                  anchorEl={menuAnchor}
                  open={Boolean(menuAnchor)}
                  onClose={() => setMenuAnchor(null)}
                  anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
                  transformOrigin={{ vertical: "top", horizontal: "right" }}
                >
                  {navItems.map((item) => (
                    <MenuItem
                      key={`mobile-nav-${item.to}`}
                      selected={location.pathname.startsWith(item.to)}
                      onClick={() => {
                        navigate(item.to);
                        setMenuAnchor(null);
                      }}
                    >
                      {item.label}
                    </MenuItem>
                  ))}
                  <MenuItem
                    selected={location.pathname.startsWith("/settings")}
                    onClick={() => {
                      navigate("/settings");
                      setMenuAnchor(null);
                    }}
                  >
                    Perfil
                  </MenuItem>
                  {showExitPlayInMenu ? (
                    <MenuItem
                      onClick={() => {
                        window.dispatchEvent(new CustomEvent("study-focus-exit-request"));
                        setMenuAnchor(null);
                      }}
                      sx={{
                        color: "text.primary",
                        bgcolor: "background.paper",
                        borderRadius: 1,
                        border: (t) => `1px solid ${t.palette.divider}`,
                        mx: 0.75,
                        my: 0.5,
                        "&:hover": {
                          bgcolor: "action.hover",
                        },
                      }}
                    >
                      Salir play
                    </MenuItem>
                  ) : null}
                </Menu>
              </>
            ) : (
              <Stack direction="row" alignItems="center" spacing={0.8} sx={{ minWidth: 0, flex: 1, justifyContent: "flex-end" }}>
                <Box
                  sx={{
                    display: "flex",
                    gap: 0.8,
                    overflowX: "auto",
                    overflowY: "hidden",
                    py: 0.2,
                    "&::-webkit-scrollbar": {
                      height: 6,
                    },
                    "&::-webkit-scrollbar-thumb": {
                      backgroundColor: (t) => alpha(t.palette.common.white, 0.35),
                      borderRadius: 999,
                    },
                  }}
                >
                  {navItems.map((item) => (
                    <Button
                      key={item.to}
                      component={NavLink}
                      to={item.to}
                      color="inherit"
                      sx={{
                        flex: "0 0 auto",
                        textTransform: "none",
                        borderRadius: 10,
                        px: 1.35,
                        minHeight: 34,
                        minWidth: "fit-content",
                        whiteSpace: "nowrap",
                        "&:hover": {
                          bgcolor: (t) => alpha(t.palette.common.white, 0.12),
                        },
                        "&.active": {
                          bgcolor: (t) => alpha(t.palette.common.white, 0.2),
                        },
                      }}
                    >
                      {item.label}
                    </Button>
                  ))}
                </Box>

                <IconButton
                  color="inherit"
                  aria-label="Perfil"
                  onClick={() => navigate("/settings")}
                  sx={{
                    borderRadius: 12,
                    border: (t) => `1px solid ${alpha(t.palette.common.white, 0.35)}`,
                    width: 38,
                    height: 38,
                    bgcolor: location.pathname.startsWith("/settings") ? (t) => alpha(t.palette.common.white, 0.2) : "transparent",
                  }}
                >
                  <Typography variant="body1" sx={{ lineHeight: 1 }}>👤</Typography>
                </IconButton>
              </Stack>
            )}
          </Stack>
        </Toolbar>
      </AppBar>

      <Container
        maxWidth={false}
        disableGutters
        sx={{
          width: { xs: "100%", md: "92%", xl: "84%" },
          maxWidth: 1440,
          mx: "auto",
          minHeight: isStudyMobilePlay ? "calc(100dvh - 58px)" : undefined,
          maxHeight: isStudyMobilePlay ? "calc(100dvh - 58px)" : undefined,
          overflow: isStudyMobilePlay ? "hidden" : undefined,
          px: isStudyMobilePlay ? { xs: 0.8, sm: 1.2, md: 2.75 } : { xs: 1.5, sm: 2.5, md: 2.75 },
          py: isStudyMobilePlay ? { xs: 0.5, md: 3.25 } : { xs: 2.25, md: 3.25 },
        }}
      >
        <Outlet />
      </Container>
    </Box>
  );
}
