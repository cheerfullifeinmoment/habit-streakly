import { createContext, useContext } from "react";

export interface ToastContextValue {
  pushUndo: (message: string, onUndo: () => void) => void;
}

export const ToastContext = createContext<ToastContextValue | null>(null);

export function useToasts(): ToastContextValue {
  const context = useContext(ToastContext);
  if (!context) throw new Error("useToasts must be used within a ToastProvider");
  return context;
}
