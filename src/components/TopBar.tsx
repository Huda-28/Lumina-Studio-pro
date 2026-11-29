import React from 'react';

export type StudioSection = 'workspace' | 'album-queue' | 'batch-audit' | 'export-gallery';

interface TopBarProps {
  activeSection: StudioSection;
  onSelectSection: (section: StudioSection) => void;
  onEnhanceAll: () => void;
  isBatchEnhancing: boolean;
  totalPhotos: number;
  enhancedCount: number;
}

export const TopBar: React.FC<TopBarProps> = ({
  activeSection,
  onSelectSection,
  onEnhanceAll,
  isBatchEnhancing,
  totalPhotos,
  enhancedCount,
}) => {
  const navItems: { id: StudioSection; label: string }[] = [
    { id: 'workspace', label: 'Workspace' },
    { id: 'album-queue', label: 'Album Queue' },
    { id: 'batch-audit', label: 'Batch Audit' },
    { id: 'export-gallery', label: 'Export Gallery' },
  ];

  return (
    <header className="flex items-center justify-between gap-8 px-6 py-3.5 bg-[#09090B] border-b border-zinc-800/90 sticky top-0 z-30">
      {/* Zone 1: Single text element wordmark */}
      <a
        href="#workspace"
        onClick={(e) => {
          e.preventDefault();
          onSelectSection('workspace');
        }}
        className="text-lg font-bold tracking-tight text-zinc-100 font-display whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded"
      >
        Lumina Studio Pro
      </a>

      {/* Zone 2: 4 concise single-line text navigation links */}
      <nav aria-label="Studio navigation" className="hidden md:flex items-center gap-7 text-sm font-medium">
        {navItems.map((item) => {
          const isActive = activeSection === item.id;
          return (
            <a
              key={item.id}
              href={`#${item.id}`}
              onClick={(e) => {
                e.preventDefault();
                onSelectSection(item.id);
              }}
              className={`whitespace-nowrap shrink-0 py-1 transition-colors border-b-2 ${
                isActive
                  ? 'text-zinc-100 border-blue-500'
                  : 'text-zinc-400 border-transparent hover:text-zinc-100 hover:border-zinc-700'
              }`}
            >
              {item.label}
            </a>
          );
        })}
      </nav>

      {/* Zone 3: 1 primary action */}
      <div className="flex items-center shrink-0">
        <button
          type="button"
          onClick={onEnhanceAll}
          disabled={isBatchEnhancing || totalPhotos === 0}
          className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-500 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
        >
          {isBatchEnhancing
            ? 'Enhancing Album...'
            : enhancedCount === totalPhotos && totalPhotos > 0
            ? `Re-Master Album (${totalPhotos})`
            : `Enhance Entire Album (${totalPhotos})`}
        </button>
      </div>
    </header>
  );
};
