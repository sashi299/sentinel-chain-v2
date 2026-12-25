import React from 'react'

const STYLES = {
  Implemented: 'bg-teal-50 text-teal-800 border-teal-200',
  Prototype: 'bg-sky-50 text-sky-800 border-sky-200',
  Mock: 'bg-amber-50 text-amber-800 border-amber-200',
  'Integration Pending': 'bg-indigo-50 text-indigo-800 border-indigo-200',
  Planned: 'bg-slate-100 text-slate-700 border-slate-300',
}

export default function StatusBadge({ status, className = '' }) {
  const cls = STYLES[status] || STYLES.Planned
  return (
    <span
      className={`inline-flex items-center whitespace-nowrap px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${cls} ${className}`}
    >
      {status}
    </span>
  )
}
