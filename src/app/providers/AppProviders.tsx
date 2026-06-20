import { PropsWithChildren } from "react";
import { CssBaseline } from "@mui/material";
import { ThemeProvider, alpha, createTheme } from "@mui/material/styles";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const queryClient = new QueryClient();

const theme = createTheme({
  shape: {
    borderRadius: 12,
  },
  palette: {
    mode: "light",
    primary: {
      main: "#0b57d0",
      light: "#4e86ff",
      dark: "#003b95",
      contrastText: "#ffffff",
    },
    secondary: {
      main: "#386a20",
    },
    background: {
      default: "#f6f8fe",
      paper: "#ffffff",
    },
    divider: alpha("#0b57d0", 0.14),
    text: {
      primary: "#1a1c1e",
      secondary: "#44474f",
    },
  },
  typography: {
    fontFamily: "Open Sans, \"Helvetica Neue\", Arial, sans-serif",
    h4: {
      fontSize: "1.95rem",
      lineHeight: 1.2,
      fontWeight: 700,
      letterSpacing: -0.2,
    },
    h5: {
      fontSize: "1.5rem",
      lineHeight: 1.22,
      fontWeight: 700,
      letterSpacing: -0.1,
    },
    h6: {
      fontSize: "1.16rem",
      lineHeight: 1.3,
      fontWeight: 700,
    },
    subtitle1: {
      fontSize: "1rem",
      lineHeight: 1.4,
      fontWeight: 600,
    },
    body2: {
      fontSize: "0.875rem",
      lineHeight: 1.5,
    },
    caption: {
      fontSize: "0.75rem",
      lineHeight: 1.45,
      letterSpacing: 0.2,
    },
    button: {
      textTransform: "none",
      fontWeight: 600,
      letterSpacing: 0,
    },
  },
  components: {
    MuiCssBaseline: {
      styleOverrides: {
        body: {
          backgroundImage:
            "radial-gradient(1200px 600px at -10% -20%, rgba(11,87,208,0.10), transparent 55%), radial-gradient(900px 500px at 120% 0%, rgba(78,134,255,0.10), transparent 45%)",
        },
      },
    },
    MuiPaper: {
      defaultProps: {
        elevation: 0,
      },
      styleOverrides: {
        root: {
          borderRadius: 16,
          border: `1px solid ${alpha("#0b57d0", 0.12)}`,
          backgroundImage: "none",
        },
      },
    },
    MuiCard: {
      styleOverrides: {
        root: {
          borderRadius: 18,
        },
      },
    },
    MuiButton: {
      defaultProps: {
        disableElevation: true,
        size: "medium",
      },
      styleOverrides: {
        root: {
          borderRadius: 12,
          minHeight: 38,
          paddingInline: 16,
          paddingBlock: 7,
          transition: "background-color 160ms ease, border-color 160ms ease, box-shadow 160ms ease",
          "&.Mui-focusVisible": {
            outline: "none",
            boxShadow: `0 0 0 3px ${alpha("#0b57d0", 0.24)}`,
          },
        },
        contained: {
          boxShadow: "none",
          "&:hover": {
            boxShadow: "none",
            backgroundColor: "#0a4db8",
          },
        },
        outlined: {
          borderWidth: 1,
          "&:hover": {
            borderWidth: 1,
            backgroundColor: alpha("#0b57d0", 0.06),
          },
        },
        text: {
          "&:hover": {
            backgroundColor: alpha("#0b57d0", 0.08),
          },
        },
      },
    },
    MuiIconButton: {
      styleOverrides: {
        root: {
          borderRadius: 10,
          padding: 8,
          transition: "background-color 160ms ease, box-shadow 160ms ease",
          "&.Mui-focusVisible": {
            outline: "none",
            boxShadow: `0 0 0 3px ${alpha("#0b57d0", 0.24)}`,
          },
        },
      },
    },
    MuiDialog: {
      styleOverrides: {
        paper: {
          borderRadius: 22,
          paddingTop: 4,
        },
      },
    },
    MuiDialogTitle: {
      styleOverrides: {
        root: {
          fontWeight: 700,
          paddingBottom: 8,
        },
      },
    },
    MuiDialogContent: {
      styleOverrides: {
        root: {
          paddingTop: 12,
          paddingLeft: 22,
          paddingRight: 22,
          paddingBottom: 18,
        },
      },
    },
    MuiDialogActions: {
      styleOverrides: {
        root: {
          padding: "8px 22px 18px",
          gap: 8,
        },
      },
    },
    MuiMenu: {
      styleOverrides: {
        paper: {
          borderRadius: 12,
          border: `1px solid ${alpha("#0b57d0", 0.14)}`,
          boxShadow: "0 8px 28px rgba(11, 22, 44, 0.14)",
        },
        list: {
          paddingTop: 6,
          paddingBottom: 6,
        },
      },
    },
    MuiDrawer: {
      styleOverrides: {
        paper: {
          borderTopLeftRadius: 18,
          borderTopRightRadius: 18,
        },
      },
    },
    MuiTextField: {
      defaultProps: {
        variant: "outlined",
        size: "small",
      },
    },
    MuiOutlinedInput: {
      styleOverrides: {
        root: {
          borderRadius: 12,
          backgroundColor: "#fbfcff",
          transition: "border-color 140ms ease, box-shadow 140ms ease",
          "&:hover .MuiOutlinedInput-notchedOutline": {
            borderColor: alpha("#0b57d0", 0.55),
          },
          "&.Mui-focused .MuiOutlinedInput-notchedOutline": {
            borderWidth: 2,
          },
          "&.Mui-focused": {
            boxShadow: `0 0 0 3px ${alpha("#0b57d0", 0.16)}`,
          },
        },
        notchedOutline: {
          borderColor: alpha("#0b57d0", 0.22),
        },
        input: {
          paddingTop: 11,
          paddingBottom: 11,
          paddingLeft: 12,
          paddingRight: 12,
        },
      },
    },
    MuiSelect: {
      styleOverrides: {
        select: {
          borderRadius: 14,
        },
      },
    },
    MuiAutocomplete: {
      styleOverrides: {
        paper: {
          borderRadius: 12,
          border: `1px solid ${alpha("#0b57d0", 0.16)}`,
        },
      },
    },
    MuiChip: {
      styleOverrides: {
        root: {
          borderRadius: 8,
          fontWeight: 500,
          height: 28,
        },
      },
    },
    MuiMenuItem: {
      styleOverrides: {
        root: {
          minHeight: 38,
          borderRadius: 8,
          marginInline: 4,
          marginBlock: 2,
          paddingLeft: 10,
          paddingRight: 10,
        },
      },
    },
    MuiAlert: {
      styleOverrides: {
        root: {
          borderRadius: 12,
          paddingTop: 8,
          paddingBottom: 8,
          paddingLeft: 12,
          paddingRight: 12,
        },
      },
    },
    MuiTable: {
      styleOverrides: {
        root: {
          borderCollapse: "separate",
          borderSpacing: 0,
        },
      },
    },
    MuiTableCell: {
      styleOverrides: {
        head: {
          fontWeight: 700,
          color: "#2c3138",
          backgroundColor: "#f2f5fc",
          paddingTop: 12,
          paddingBottom: 12,
          paddingLeft: 14,
          paddingRight: 14,
        },
        root: {
          paddingTop: 10,
          paddingBottom: 10,
          paddingLeft: 14,
          paddingRight: 14,
        },
      },
    },
  },
});

export function AppProviders({ children }: PropsWithChildren) {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider theme={theme}>
        <CssBaseline />
        {children}
      </ThemeProvider>
    </QueryClientProvider>
  );
}
