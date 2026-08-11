import { ChatWorkspaceLoader } from "@/components/chat-workspace-loader";
import { LoginForm } from "@/components/login-form";
import { cookies } from "next/headers";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/auth";

export default async function Home() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  return verifySessionToken(token) ? <ChatWorkspaceLoader /> : <LoginForm />;
}
