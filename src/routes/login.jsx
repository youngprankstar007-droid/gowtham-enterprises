import { createFileRoute } from "@tanstack/react-router";
import { LoginPage } from "@/components/auth/LoginPage";
import { createElement } from "react";
import StaticbotLoginPage, { staticbotSignInChoice } from "../components/staticbot/StaticbotLoginPage";

// Staticbot: which page /login shows is the project's choice (VITE_STATICBOT_SIGN_IN) — the app's
// own page (also at /login-password) or Staticbot's email-code page (also at /login-code).
function StaticbotSignIn() {
  if (typeof window === "undefined") return null;
  return createElement(staticbotSignInChoice() === "app" ? LoginPage : StaticbotLoginPage);
}

export const Route = createFileRoute("/login")({ ssr: false, component: StaticbotSignIn });