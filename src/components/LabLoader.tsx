'use client';

import dynamic from 'next/dynamic';

const Lab = dynamic(() => import('./Lab'), { ssr: false });
const PortraitSheet = dynamic(() => import('./PortraitSheet'), { ssr: false });

export function LabLoader({ what }: { what: 'poses' | 'portraits' }) {
  return what === 'poses' ? <Lab /> : <PortraitSheet />;
}
