import { Button, HStack, Image, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import {
  aspectRatio,
  buttonStyle,
  clipShape,
  containerBackground,
  font,
  foregroundStyle,
  padding,
  resizable,
} from '@expo/ui/swift-ui/modifiers';
import { createWidget, type WidgetEnvironment } from 'expo-widgets';

import type { VehicleWidgetProps } from './types';

/**
 * Widget del iPhone (inicio y pantalla bloqueada): patente, estado y última ubicación de un auto. Con más de
 * uno, tocarlo pasa al siguiente sin abrir la app (iOS 17+).
 * Corre aparte de la app: sin hooks, sin imports dentro y con las constantes declaradas aquí mismo.
 */
const VehicleWidget = (p: VehicleWidgetProps, env: WidgetEnvironment) => {
  'widget';
  const RED = '#CA181A';
  const cars = p.cars ?? [];
  const n = cars.length;
  const i = n ? (((p.index ?? 0) % n) + n) % n : 0;
  const car = cars[i];
  const name = car?.name ?? 'Tus autos';
  const plate = car?.plate ?? '';
  const label = car?.label ?? 'Abre LATGPS para ver su estado';
  const address = car?.address ?? '';
  const tone = !car
    ? '#B5B5AF'
    : car.state === 'moving'
      ? '#3CB371'
      : car.state === 'alert'
        ? RED
        : car.state === 'offline'
          ? '#8A8A85'
          : '#E8E8E3';

  // Pantalla bloqueada: una línea con el estado.
  if (env.widgetFamily === 'accessoryInline') {
    return <Text>{plate ? `${plate} · ${label}` : label}</Text>;
  }
  if (env.widgetFamily === 'accessoryRectangular') {
    return (
      <VStack alignment="leading" spacing={1}>
        <Text modifiers={[font({ weight: 'bold', size: 15 })]}>{plate || name}</Text>
        <Text modifiers={[font({ size: 13 })]}>{label}</Text>
        <Text modifiers={[font({ size: 12 })]}>{address}</Text>
      </VStack>
    );
  }

  const small = env.widgetFamily === 'systemSmall';
  const content = (
    <VStack alignment="leading" spacing={small ? 3 : 5}>
      <HStack spacing={6}>
        <Text modifiers={[font({ weight: 'heavy', size: 13 }), foregroundStyle(RED)]}>LATGPS</Text>
        <Spacer />
        <Text modifiers={[font({ size: 12 }), foregroundStyle('#8A8A85')]}>{car?.time ?? ''}</Text>
      </HStack>
      <Text
        modifiers={[font({ weight: 'bold', size: small ? 17 : 20 }), foregroundStyle('#FFFFFF')]}
      >
        {name}
      </Text>
      <Text modifiers={[font({ weight: 'semibold', size: 12 }), foregroundStyle('#B5B5AF')]}>
        {plate}
      </Text>
      <Spacer />
      <Text modifiers={[font({ weight: 'semibold', size: 13 }), foregroundStyle(tone)]}>
        {label}
      </Text>
      <Text modifiers={[font({ size: 12 }), foregroundStyle('#B5B5AF')]}>{address}</Text>
      {n > 1 && (
        <Text modifiers={[font({ size: 11 }), foregroundStyle('#8A8A85'), padding({ top: 2 })]}>
          {cars.map((_, k) => (k === i ? '●' : '○')).join(' ')}
        </Text>
      )}
    </VStack>
  );

  // Mediano: mini mapa a la derecha (el chico no tiene espacio).
  const body =
    !small && car?.map ? (
      <HStack spacing={12}>
        {content}
        <Image
          uiImage={car.map}
          modifiers={[
            resizable(),
            aspectRatio({ ratio: 1, contentMode: 'fill' }),
            clipShape('roundedRectangle', 14),
          ]}
        />
      </HStack>
    ) : (
      content
    );

  return (
    <VStack modifiers={[containerBackground('#1D1D1B', 'widget')]}>
      {n > 1 ? (
        <Button
          target="next-car"
          onPress={() => ({ index: (i + 1) % n })}
          modifiers={[buttonStyle('plain')]}
        >
          {body}
        </Button>
      ) : (
        body
      )}
    </VStack>
  );
};

export default createWidget('VehicleWidget', VehicleWidget, { cars: [], index: 0 });
