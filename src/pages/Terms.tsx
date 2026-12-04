import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { UI } from '../lib/theme'
import { TERMS, SUBSCRIBE_REASONS, DONT_SUBSCRIBE_REASONS } from '../lib/terms'
import SiteHeader from '../components/SiteHeader'
import SiteFooter from '../components/SiteFooter'

/** The public Terms and Conditions page, linked from every footer. */
export default function Terms() {
  return (
    <div className="min-h-screen bg-white">
      <SiteHeader>
        <Link to="/" className="text-[14px] font-bold underline" style={{ color: UI.muted }}>
          الرئيسية
        </Link>
      </SiteHeader>

      <main className="mx-auto max-w-3xl px-5 pb-20 pt-14 sm:px-8 sm:pt-20" dir="rtl">
        <h1
          className="text-center text-[36px] font-black leading-[1.12] tracking-tight sm:text-[52px]"
          style={{ color: UI.ink }}
        >
          الشروط <span style={{ color: UI.pinkInk }}>والأحكام</span>
        </h1>
        <p className="mx-auto mt-5 max-w-xl text-center text-[17px] leading-relaxed" style={{ color: UI.muted }}>
          بالاشتراك في التحدي أنت توافق على البنود التالية — اقرأها كاملة قبل ما تشترك.
        </p>

        <div className="mt-10 rounded-[20px] border p-6 sm:p-8" style={{ borderColor: UI.line }}>
          <ul className="flex flex-col gap-3">
            {TERMS.map((t, i) => (
              <Bullet key={i}>{t}</Bullet>
            ))}
          </ul>

          <h2 className="mt-8 text-[20px] font-black tracking-tight" style={{ color: '#0F9D58' }}>
            اشترك لو...
          </h2>
          <ul className="mt-3 flex flex-col gap-3">
            {SUBSCRIBE_REASONS.map((item, i) => (
              <Bullet key={i}>{item}</Bullet>
            ))}
          </ul>

          <h2 className="mt-8 text-[20px] font-black tracking-tight" style={{ color: '#D93025' }}>
            متشتركش لو...
          </h2>
          <ul className="mt-3 flex flex-col gap-3">
            {DONT_SUBSCRIBE_REASONS.map((item, i) => (
              <Bullet key={i}>{item}</Bullet>
            ))}
          </ul>
        </div>

        <div className="mt-10 flex justify-center">
          <Link
            to="/join"
            className="inline-flex items-center gap-2 rounded-full px-9 py-3.5 text-[17px] font-bold transition hover:brightness-95"
            style={{ backgroundColor: UI.pink, color: UI.ink }}
          >
            انضم للتحدي
            <span aria-hidden="true">←</span>
          </Link>
        </div>
      </main>

      <SiteFooter />
    </div>
  )
}

/** One line of the list: a pink dot and the text, no numbers. */
function Bullet({ children }: { children: ReactNode }) {
  return (
    <li className="flex gap-3 text-[16px] leading-relaxed" style={{ color: UI.ink }}>
      <span
        className="mt-[10px] h-[6px] w-[6px] shrink-0 rounded-full"
        style={{ backgroundColor: UI.pinkInk }}
        aria-hidden="true"
      />
      <span>{children}</span>
    </li>
  )
}
