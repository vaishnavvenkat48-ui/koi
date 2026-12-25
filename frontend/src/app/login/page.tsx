import type { Metadata } from "next";
import { AccountPage } from "./AccountPage";

export const metadata: Metadata = { title: "Sign in to KOI" };

export default function Login() {
  return <AccountPage title="Sign in to KOI" intro="Your watchlist and saved reports are waiting." />;
}
