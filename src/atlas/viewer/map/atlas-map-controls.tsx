import {
  BookOpen,
  Crosshair,
  Info,
  Minus,
  Plus,
  RotateCcw,
  Undo2,
} from 'lucide-react';
import type { PlanWorkstreamNode } from '@/atlas/model/snapshot';
import { IconButton } from '../explorer-presentation';

const zoomButtonStep = 0.18;

export const AtlasMapControls = ({
  edgeFocusBackNode,
  focusEdgeBackNode,
  autoFocusEnabled,
  setAutoFocusEnabled,
  resetBranches,
  zoomBy,
  resetViewport,
  selectedNode,
  detailOpen,
  setDetailOpen,
}: {
  edgeFocusBackNode: PlanWorkstreamNode | null;
  focusEdgeBackNode: () => void;
  autoFocusEnabled: boolean;
  setAutoFocusEnabled: React.Dispatch<React.SetStateAction<boolean>>;
  resetBranches: () => void;
  zoomBy: (factor: number) => void;
  resetViewport: () => void;
  selectedNode: PlanWorkstreamNode | null;
  detailOpen: boolean;
  setDetailOpen: (open: boolean) => void;
}) => (
  <>
    <div className='pointer-events-auto absolute right-4 top-4 z-40 flex items-center gap-2 rounded-lg border border-border/70 bg-background/78 p-2 shadow-lg backdrop-blur-xl max-sm:top-[72px] lg:right-[432px]'>
        {edgeFocusBackNode ? (
          <IconButton
            label={`Back to ${edgeFocusBackNode.shortTitle}`}
            onClick={focusEdgeBackNode}
          >
            <Undo2 className='size-4' />
          </IconButton>
        ) : null}
        <IconButton
          active={autoFocusEnabled}
          label={autoFocusEnabled ? 'Disable Auto Focus' : 'Enable Auto Focus'}
          onClick={() => setAutoFocusEnabled(current => !current)}
        >
          <Crosshair className='size-4' />
        </IconButton>
        <IconButton label='Reset Branches' onClick={resetBranches}>
          <BookOpen className='size-4' />
        </IconButton>
      </div>

    <div className='pointer-events-auto absolute bottom-4 left-4 z-40 flex items-center gap-2 rounded-lg border border-border/70 bg-background/78 p-2 shadow-lg backdrop-blur-xl'>
        <IconButton label='Zoom out' onClick={() => zoomBy(-zoomButtonStep)}>
          <Minus className='size-4' />
        </IconButton>
        <IconButton label='Reset view' onClick={resetViewport}>
          <RotateCcw className='size-4' />
        </IconButton>
        <IconButton label='Zoom in' onClick={() => zoomBy(zoomButtonStep)}>
          <Plus className='size-4' />
        </IconButton>
      </div>

    {selectedNode && !detailOpen ? (
      <div className='pointer-events-auto absolute bottom-4 right-4 z-40 rounded-lg border border-border/70 bg-background/78 p-2 shadow-lg backdrop-blur-xl'>
        <IconButton label='Open detail' onClick={() => setDetailOpen(true)}>
          <Info className='size-4' />
        </IconButton>
      </div>
    ) : null}
  </>
);
