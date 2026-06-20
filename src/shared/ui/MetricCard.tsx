import { Paper, Typography } from "@mui/material";
import { alpha, type Theme } from "@mui/material/styles";

type MetricTone = "primary" | "success" | "warning" | "error";

type MetricCardProps = {
  title: string;
  value: string | number;
  tone?: MetricTone;
};

export function MetricCard({ title, value, tone = "primary" }: MetricCardProps) {
  const getToneColor = (theme: Theme) => {
    switch (tone) {
      case "success":
        return theme.palette.success.main;
      case "warning":
        return theme.palette.warning.main;
      case "error":
        return theme.palette.error.main;
      default:
        return theme.palette.primary.main;
    }
  };

  return (
    <Paper
      elevation={0}
      sx={{
        p: 2,
        flex: 1,
        bgcolor: (theme) => alpha(getToneColor(theme), 0.1),
      }}
    >
      <Typography variant="body2" color="text.secondary">
        {title}
      </Typography>
      <Typography variant="h4" fontWeight={700}>
        {value}
      </Typography>
    </Paper>
  );
}
