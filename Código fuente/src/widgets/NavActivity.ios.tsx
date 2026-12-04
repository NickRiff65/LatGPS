import { HStack, ProgressView, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import { font, foregroundStyle, padding, tint } from '@expo/ui/swift-ui/modifiers';
import { createLiveActivity } from 'expo-widgets';

import type { NavActivityProps } from './types';

/**
 * Live Activity de la navegación: la próxima maniobra y la llegada en la pantalla bloqueada y en la
 * Dynamic Island. Corre aparte de la app: sin hooks ni constantes de afuera.
 */
const NavActivity = (p: NavActivityProps) => {
  'widget';
  const RED = '#CA181A';
  return {
    banner: (
      <VStack alignment="leading" spacing={6} modifiers={[padding({ all: 14 })]}>
        <HStack spacing={8}>
          <Text modifiers={[font({ weight: 'heavy', size: 22 }), foregroundStyle(RED)]}>
            {p.stepDistance}
          </Text>
          <Spacer />
          <Text
            modifiers={[
              font({ weight: 'semibold', size: 13 }),
              foregroundStyle({ type: 'hierarchical', style: 'secondary' }),
            ]}
          >
            {`Llegas ${p.eta}`}
          </Text>
        </HStack>
        <Text modifiers={[font({ weight: 'semibold', size: 16 })]}>{p.instruction}</Text>
        <ProgressView value={p.progress} modifiers={[tint(RED)]} />
        <Text
          modifiers={[
            font({ size: 12 }),
            foregroundStyle({ type: 'hierarchical', style: 'secondary' }),
          ]}
        >
          {`${p.destination} · ${p.remaining}`}
        </Text>
      </VStack>
    ),
    compactLeading: (
      <Text modifiers={[font({ weight: 'bold', size: 14 }), foregroundStyle(RED)]}>
        {p.stepDistance}
      </Text>
    ),
    compactTrailing: <Text modifiers={[font({ weight: 'semibold', size: 14 })]}>{p.eta}</Text>,
    minimal: (
      <Text modifiers={[font({ weight: 'bold', size: 12 }), foregroundStyle(RED)]}>
        {p.stepDistance}
      </Text>
    ),
    expandedLeading: (
      <Text modifiers={[font({ weight: 'heavy', size: 20 }), foregroundStyle(RED)]}>
        {p.stepDistance}
      </Text>
    ),
    expandedTrailing: <Text modifiers={[font({ weight: 'semibold', size: 15 })]}>{p.eta}</Text>,
    expandedBottom: (
      <VStack alignment="leading" spacing={4}>
        <Text modifiers={[font({ weight: 'semibold', size: 15 })]}>{p.instruction}</Text>
        <Text
          modifiers={[
            font({ size: 12 }),
            foregroundStyle({ type: 'hierarchical', style: 'secondary' }),
          ]}
        >
          {`${p.destination} · ${p.remaining}`}
        </Text>
      </VStack>
    ),
  };
};

export default createLiveActivity('NavActivity', NavActivity);
