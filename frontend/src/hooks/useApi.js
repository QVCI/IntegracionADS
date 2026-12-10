import { createContext, useContext } from 'react';

export const ApiContext = createContext(null);
/** El cliente API y el usuario de sesión (Agente 1) se proveen en la raíz de la app. */
export const useApi = () => useContext(ApiContext);
