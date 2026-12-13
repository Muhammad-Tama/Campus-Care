import { createContext, useContext } from "react";
import { useAppData } from "./AppDataContext";

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }) {
  const { db } = useAppData();
  const user = db.user?.active && !db.user.mustChangePassword ? db.user : undefined;
  return <AuthContext.Provider value={{ user }}>{children}</AuthContext.Provider>;
}
