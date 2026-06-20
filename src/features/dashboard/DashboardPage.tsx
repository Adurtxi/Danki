import { useQuery } from "@tanstack/react-query";
import { Button, CircularProgress, Stack, Typography } from "@mui/material";
import { useTheme } from "@mui/material/styles";
import { Link as RouterLink } from "react-router-dom";
import { ResponsiveContainer, Tooltip, XAxis, YAxis, CartesianGrid, BarChart, Bar } from "recharts";
import { fetchStatsDataset } from "@/shared/api/statsApi";
import { buildStatsModel } from "@/shared/lib/stats";
import { SectionCard } from "@/shared/ui/SectionCard";
import { MetricCard } from "@/shared/ui/MetricCard";

export function DashboardPage() {
  const theme = useTheme();
  const statsQuery = useQuery({
    queryKey: ["stats", "dataset"],
    queryFn: fetchStatsDataset,
  });

  const model = statsQuery.data ? buildStatsModel(statsQuery.data, 7) : null;

  return (
    <Stack spacing={2.5}>
      <Stack direction={{ xs: "column", md: "row" }} justifyContent="space-between" alignItems="center" gap={1}>
        <Typography variant="h4" fontWeight={700}>
          Dashboard
        </Typography>
        <Stack direction="row" spacing={1}>
          <Button component={RouterLink} to="/study" variant="contained">
            Empezar estudio
          </Button>
          <Button component={RouterLink} to="/import" variant="outlined">
            Importar excel
          </Button>
        </Stack>
      </Stack>

      {statsQuery.isLoading ? (
        <SectionCard sx={{ p: 3 }}>
          <Stack direction="row" spacing={1.5} alignItems="center">
            <CircularProgress size={20} />
            <Typography>Cargando resumen...</Typography>
          </Stack>
        </SectionCard>
      ) : null}

      {statsQuery.isError ? (
        <SectionCard sx={{ p: 3 }}>
          <Typography color="error.main">No se pudo cargar el dashboard. Revisa que la API este activa.</Typography>
        </SectionCard>
      ) : null}

      {model ? (
        <>
          <Stack direction={{ xs: "column", md: "row" }} spacing={2}>
            <MetricCard title="Pendientes hoy" value={model.kpis.dueToday} tone="primary" />
            <MetricCard title="Revisadas hoy" value={model.kpis.reviewedToday} tone="success" />
            <MetricCard title="Nuevas hoy" value={model.kpis.newToday} tone="warning" />
            <MetricCard title="Accuracy 7d" value={`${model.kpis.accuracy}%`} tone="error" />
          </Stack>

          <SectionCard>
            <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1.5 }}>
              <Typography variant="h6">Revisiones ultimos 7 dias</Typography>
              <Button component={RouterLink} to="/stats" size="small" variant="outlined">
                Ver estadisticas completas
              </Button>
            </Stack>
            <ResponsiveContainer width="100%" height={260}>
              <BarChart data={model.reviewsByDay}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="day" />
                <YAxis allowDecimals={false} />
                <Tooltip />
                <Bar dataKey="total" fill={theme.palette.primary.main} radius={[5, 5, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </SectionCard>
        </>
      ) : null}
    </Stack>
  );
}
