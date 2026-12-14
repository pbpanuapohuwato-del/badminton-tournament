'use client'

export type ConfirmDialogState = {
  title: string
  message: string
  confirmLabel?: string
  variant?: 'danger' | 'warning'
  onConfirm: () => void | Promise<void>
} | null

export default function ConfirmModal({
  dialog,
  onClose,
}: {
  dialog: ConfirmDialogState
  onClose: () => void
}) {
  if (!dialog) return null

  const isDanger = (dialog.variant ?? 'danger') === 'danger'

  return (
    <div
      className="fixed inset-0 z-[70] bg-black/65 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-slate-800 border border-slate-700 rounded-2xl max-w-sm w-full p-6 shadow-2xl space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start gap-3">
          <div
            className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 text-lg ${
              isDanger
                ? 'bg-red-500/15 text-red-400 border border-red-500/30'
                : 'bg-amber-500/15 text-amber-400 border border-amber-500/30'
            }`}
          >
            {isDanger ? '⚠' : '❓'}
          </div>
          <div>
            <h3 className="text-base font-bold text-white">{dialog.title}</h3>
            <p className="text-xs text-slate-300 mt-1 leading-relaxed">{dialog.message}</p>
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-slate-700 px-4 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-600 transition"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={() => {
              const fn = dialog.onConfirm
              onClose()
              void fn()
            }}
            className={`rounded-lg px-4 py-2 text-xs font-semibold text-white transition ${
              isDanger
                ? 'bg-red-600 hover:bg-red-500'
                : 'bg-indigo-600 hover:bg-indigo-500'
            }`}
          >
            {dialog.confirmLabel ?? 'Ya, Lanjutkan'}
          </button>
        </div>
      </div>
    </div>
  )
}
