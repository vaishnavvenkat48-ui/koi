import type { Metadata } from "next";
import { Logo } from "@/components/TopBar";
import { LoginForm } from "./LoginForm";
import { Story } from "./Story";

export const metadata: Metadata = { title: "Sign in to KOI" };

export default function Login() {
  return (
    <div className="flex min-h-svh flex-col lg:grid lg:grid-cols-2">
      <main className="contents lg:flex lg:flex-col lg:px-10 lg:pb-10">
        <div className="flex h-14 shrink-0 items-center px-5 md:px-10 lg:h-16 lg:px-0"><Logo withName href="/" /></div>
        <div className="rise order-last mx-auto w-full max-w-[440px] px-5 pb-10 pt-6 lg:order-none lg:my-auto lg:max-w-[400px] lg:p-0">
          <h1 className="text-[36px] font-semibold leading-tight tracking-[-0.02em]">Sign in to KOI</h1>
          <p className="mt-2 text-[16px] text-ink-200">This copy of KOI is private. Enter its password to continue.</p>
          <LoginForm />
        </div>
      </main>
      <div className="h-[42svh] lg:sticky lg:top-0 lg:h-svh"><Story /></div>
    </div>
  );
}
