"use client";

import { createContext, useContext } from "react";

const Automatic = createContext(false);
export const AutomaticProvider = Automatic.Provider;

/** As mensagens aos pacientes saem sozinhas: as telas contam isso em vez de pedir que alguém mande. */
export const useAutomaticMessages = () => useContext(Automatic);
