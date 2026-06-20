import { Paper, type PaperProps } from "@mui/material";
import type { PropsWithChildren } from "react";

type SectionCardProps = PropsWithChildren<
  Omit<PaperProps, "children"> & {
    compact?: boolean;
  }
>;

export function SectionCard({ children, compact = false, sx, ...paperProps }: SectionCardProps) {
  return (
    <Paper
      elevation={0}
      sx={{
        p: compact ? 2 : 2.5,
        ...sx,
      }}
      {...paperProps}
    >
      {children}
    </Paper>
  );
}
