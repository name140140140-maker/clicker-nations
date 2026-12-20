import { createContext, useContext } from "react";

/* Спільний стан застосунку для екранів: мова й переклад, нік, налаштування, профіль, тост */
export const AppCtx = createContext(null);
export const useApp = () => useContext(AppCtx);
