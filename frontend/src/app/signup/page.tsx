import type { Metadata } from "next";
import { AccountPage } from "../login/AccountPage";

export const metadata: Metadata = { title: "Create your KOI account" };

export default function SignUp() {
  return <AccountPage signUp title="Create your account" intro="It's free. You get your own watchlist and saved reports." />;
}
