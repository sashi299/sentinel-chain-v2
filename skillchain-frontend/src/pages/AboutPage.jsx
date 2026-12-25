import React from 'react'
import { Link } from 'react-router-dom'
import { Shield, Lock, FileCheck2, Network } from 'lucide-react'

export default function AboutPage() {
  return (
    <div className="max-w-4xl mx-auto space-y-8 pb-12">
      <div className="bg-white border border-slate-200 rounded-2xl p-8 shadow-sm space-y-4">
        <div className="inline-flex items-center gap-2 text-teal-800 bg-teal-50 border border-teal-200 px-3 py-1 rounded-full text-xs font-semibold">
          <Shield className="w-3.5 h-3.5" /> About Sentinel Chain
        </div>
        <h1 className="text-3xl font-extrabold text-[#0F172A]">Your Identity. Your Documents. Your Trust.</h1>
        <p className="text-slate-600 leading-relaxed">
          Sentinel Chain is an independent AI and blockchain-powered digital identity, credential, and document verification platform evolved from the original SkillChain repository. It operates independently without requiring DigiLocker. A future DigiLocker connector may be integrated only through authorized partner pathways; the current adapter is strictly labeled <strong>Mock/Sandbox</strong>.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-2 shadow-sm">
          <Lock className="w-5 h-5 text-[#1E3A5F]" />
          <h2 className="font-bold text-[#0F172A]">Off-Chain Privacy</h2>
          <p className="text-sm text-slate-600">Original PDFs and images are encrypted off-chain with <strong>AES-256-GCM</strong> (legacy Fernet decrypt preserved) using opaque UUID filenames.</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-2 shadow-sm">
          <FileCheck2 className="w-5 h-5 text-[#0D9488]" />
          <h2 className="font-bold text-[#0F172A]">Signed Provenance</h2>
          <p className="text-sm text-slate-600">AI extraction and OCR assist human review only. Only authorized issuer Ed25519 signatures verified server-side establish credential provenance.</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-2 shadow-sm">
          <Network className="w-5 h-5 text-[#1E3A5F]" />
          <h2 className="font-bold text-[#0F172A]">Minimal Ledger</h2>
          <p className="text-sm text-slate-600">Migrated from deprecated Polygon Mumbai (80001) to Polygon Amoy (80002). Only opaque refs and salted commitments go on-chain — zero PII.</p>
        </div>
      </div>

      <div className="bg-slate-900 text-slate-200 rounded-2xl p-6 flex flex-wrap items-center justify-between gap-4">
        <p className="text-sm">Explore the role-based prototype or verify an issued credential.</p>
        <div className="flex gap-3">
          <Link to="/demo" className="px-4 py-2 rounded-lg bg-[#0D9488] text-white text-sm font-semibold hover:bg-teal-600">Guided Demo</Link>
          <Link to="/roadmap" className="px-4 py-2 rounded-lg bg-slate-700 text-white text-sm font-semibold hover:bg-slate-600">Scope &amp; Roadmap</Link>
        </div>
      </div>
    </div>
  )
}
