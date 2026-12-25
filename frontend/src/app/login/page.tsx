import type { Metadata } from "next";
import Image from "next/image";
import { Logo } from "@/components/TopBar";
import koi from "../koi.jpg";
import { LoginForm } from "./LoginForm";

export const metadata: Metadata = { title: "Sign in to KOI" };

export default function Login() {
  return (
    <div className="flex min-h-svh flex-col-reverse justify-end lg:grid lg:grid-cols-2">
      <main className="flex flex-1 flex-col px-5 pb-10 md:px-10">
        <div className="hidden h-16 items-center lg:flex"><Logo withName href="/" /></div>
        <div className="rise mx-auto w-full max-w-[400px] pt-10 lg:my-auto lg:pt-0">
          <h1 className="text-[36px] font-semibold leading-tight tracking-[-0.02em]">Sign in to KOI</h1>
          <p className="mt-2 text-[16px] text-ink-200">This copy of KOI is private. Enter its password to continue.</p>
          <LoginForm />
        </div>
      </main>
      <div className="relative h-[30svh] lg:h-auto">
        <Image src={koi} alt="" fill preload placeholder="blur" sizes="(min-width: 1024px) 50vw, 100vw"
               className="object-cover object-[60%_16%]" />
        <div className="absolute left-5 top-4 md:left-10 lg:hidden"><Logo withName href="/" /></div>
      </div>
    </div>
  );
}
