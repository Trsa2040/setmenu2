import { createRoot } from "react-dom/client";
import App from "./App";
import "./index.css";
import { installNetworkSafety } from "./lib/network-safety";

installNetworkSafety();
createRoot(document.getElementById("root")!).render(<App />);
