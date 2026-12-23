export default function LegalPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 sm:px-6 py-10 space-y-10">
      <section className="space-y-3">
        <h1 className="font-display text-3xl font-bold text-white">About Obsidian Arcade</h1>
        <p className="text-sm text-slate-300 leading-relaxed">
          Obsidian Arcade is a lightweight HTML5 gaming portal engineered for instant browser play, mobile-first thumb comfort, and shareable high-score challenges. Every game runs locally or inside a sandboxed iframe and reports results through a structured postMessage bridge.
        </p>
      </section>

      <section className="space-y-3 pt-6 border-t border-white/8">
        <h2 className="font-display text-xl font-semibold text-white">Privacy & Cookie Policy</h2>
        <p className="text-sm text-slate-300 leading-relaxed">
          We store local gameplay statistics, referral codes, and cookie preferences in your browser storage. If you choose to sign in with Google, we store your public player display name on leaderboards and keep your email address isolated inside your private account profile.
        </p>
        <p className="text-sm text-slate-400 leading-relaxed">
          Reserved advertising containers follow fixed-dimension layout guidelines to prevent content shifting and are labeled clearly as “Ad”. Third-party ad partners may set cookies only after consent is provided.
        </p>
      </section>

      <section className="space-y-3 pt-6 border-t border-white/8">
        <h2 className="font-display text-xl font-semibold text-white">DMCA & Takedown Requests</h2>
        <p className="text-sm text-slate-300 leading-relaxed">
          If you believe any game listing, thumbnail, or embedded URL published on this portal infringes your copyright, send a formal notice including the game slug, ownership proof, and contact details to{' '}
          <span className="text-[#22d3ee] font-mono">legal@obsidianarcade.example</span>. Valid notices are reviewed and removed promptly.
        </p>
      </section>
    </div>
  );
}
