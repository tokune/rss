import { vimKeyBindings } from '@frontend/hooks/useVimKeys';

interface HelpModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function HelpModal({ isOpen, onClose }: HelpModalProps) {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center z-50"
      onClick={onClose}
    >
      <div
        className="bg-zinc-900 border border-zinc-800 rounded-lg p-6 w-full max-w-md shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-xl font-bold text-white font-mono tracking-tight">Keyboard Shortcuts</h2>
          <span className="text-zinc-500 text-xs font-mono bg-zinc-800 px-2 py-1 rounded border border-zinc-700">Press ? to toggle</span>
        </div>

        <div className="space-y-1">
          <div className="grid grid-cols-2 gap-x-4 text-xs uppercase font-bold text-zinc-500 pb-2 border-b border-zinc-800 tracking-wider">
            <span>Key</span>
            <span>Action</span>
          </div>

          {vimKeyBindings.map(({ key, description }) => (
            <div
              key={key}
              className="grid grid-cols-2 gap-x-4 py-2 text-sm hover:bg-zinc-800/50 rounded transition-colors"
            >
              <kbd className="font-mono text-yellow-400 bg-zinc-950 border border-zinc-800 px-2 py-0.5 rounded w-fit text-xs shadow-sm">
                {key}
              </kbd>
              <span className="text-zinc-300 flex items-center">{description}</span>
            </div>
          ))}
        </div>

        <div className="mt-6 pt-4 border-t border-zinc-800">
          <p className="text-zinc-500 text-xs text-center font-mono">
            Vim-style navigation for power users
          </p>
        </div>
      </div>
    </div>
  );
}
