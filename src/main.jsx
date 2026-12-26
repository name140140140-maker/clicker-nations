import React from "react";
import { createRoot } from "react-dom/client";
import Catalog from "./Catalog.jsx";
import "./styles/tokens.css";
import "./styles/base.css";
import "./styles/kit.css";
import "./styles/screens.css";
import "./styles/game.css";

createRoot(document.getElementById("root")).render(<Catalog />);
