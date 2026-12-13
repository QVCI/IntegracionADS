import React from 'react';
import { createRoot } from 'react-dom/client';
import AppDesarrollo from './App.jsx';
import './estilos.css';
import './validacionEs.js';

createRoot(document.getElementById('root')).render(<React.StrictMode><AppDesarrollo /></React.StrictMode>);
