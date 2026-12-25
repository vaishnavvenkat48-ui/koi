import { Logo } from "@/components/TopBar";
import { AccountForm } from "./AccountForm";
import { Story } from "./Story";

// Sign-in and sign-up share one screen: the form beside the koi story.
export function AccountPage({ title, intro, signUp }: { title: string; intro: string; signUp?: boolean }) {
  return (
    <div className="flex min-h-svh flex-col lg:grid lg:grid-cols-2">
      <main className="contents lg:flex lg:flex-col lg:px-10 lg:pb-10">
        <div className="flex h-14 shrink-0 items-center px-5 md:px-10 lg:h-16 lg:px-0"><Logo withName href="/" /></div>
        <div className="rise order-last mx-auto w-full max-w-[440px] px-5 pb-10 pt-6 lg:order-none lg:my-auto lg:max-w-[400px] lg:p-0">
          <h1 className="text-[36px] font-semibold leading-tight tracking-[-0.02em]">{title}</h1>
          <p className="mt-2 text-[16px] text-ink-200">{intro}</p>
          <AccountForm signUp={signUp} />
        </div>
      </main>
      <div className="h-[34svh] lg:sticky lg:top-0 lg:h-svh"><Story /></div>
    </div>
  );
}
