import { Box, Button, Column, Image, Row, Text } from '@expo/ui/jetpack-compose';
import {
  background,
  cornerRadius,
  fillMaxSize,
  fillMaxWidth,
  paddingAll,
  size,
  weight,
} from '@expo/ui/jetpack-compose/modifiers';
import { createWidget } from 'expo-widgets';

import type { VehicleWidgetProps } from './types';

/**
 * Widget de Android (pantalla de inicio): patente, estado y última ubicación de un auto. Con más de uno, tocarlo
 * pasa al siguiente (sin abrir la app) y unos puntos muestran cuál es.
 * Corre aparte de la app: sin hooks, sin imports dentro y con las constantes declaradas aquí mismo.
 */
const VehicleWidget = (p: VehicleWidgetProps) => {
  'widget';
  const RED = '#CA181A';
  const cars = p.cars ?? [];
  const n = cars.length;
  const i = n ? (((p.index ?? 0) % n) + n) % n : 0;
  const car = cars[i];
  const tone = !car
    ? '#B5B5AF'
    : car.state === 'moving'
      ? '#3CB371'
      : car.state === 'alert'
        ? RED
        : car.state === 'offline'
          ? '#8A8A85'
          : '#E8E8E3';

  // Cinco líneas para que quepa en 3×2 celdas: marca, puntos de qué auto es y hora arriba; luego nombre,
  // patente, estado y dirección.
  const content = (
    <Column verticalArrangement={{ spacedBy: 1 }} modifiers={[weight(1)]}>
      <Row modifiers={[fillMaxWidth()]} verticalAlignment="center">
        <Text color={RED} style={{ fontSize: 12, fontWeight: '800' }} modifiers={[weight(1)]}>
          LATGPS
        </Text>
        {n > 1 && (
          <Text color="#B5B5AF" style={{ fontSize: 10 }}>
            {`${cars.map((_, k) => (k === i ? '●' : '○')).join(' ')}   `}
          </Text>
        )}
        <Text color="#8A8A85" style={{ fontSize: 12 }}>
          {car?.time ?? ''}
        </Text>
      </Row>
      <Text
        color="#FFFFFF"
        maxLines={1}
        overflow="ellipsis"
        style={{ fontSize: 17, fontWeight: '700' }}
      >
        {car ? `${car.name}` : 'Tus autos'}
      </Text>
      <Text color="#B5B5AF" style={{ fontSize: 12, fontWeight: '600' }}>
        {car?.plate ?? ''}
      </Text>
      <Text
        color={tone}
        maxLines={1}
        overflow="ellipsis"
        style={{ fontSize: 13, fontWeight: '600' }}
      >
        {car?.label ?? 'Abre LATGPS para ver su estado'}
      </Text>
      <Text color="#B5B5AF" maxLines={1} overflow="ellipsis" style={{ fontSize: 12 }}>
        {car?.address ?? ''}
      </Text>
    </Column>
  );

  // Mini mapa a la derecha (si la app pudo descargarlo): el auto al centro, en su color.
  const body = car?.map ? (
    <Row modifiers={[fillMaxWidth()]} verticalAlignment="center">
      {content}
      <Image
        source={{ uri: car.map }}
        contentScale="crop"
        contentDescription={`Mapa de ${car.name}`}
        modifiers={[size(92, 92), cornerRadius(16)]}
      />
    </Row>
  ) : (
    content
  );

  return (
    <Box modifiers={[fillMaxSize(), cornerRadius(24), background('#1D1D1B')]}>
      {n > 1 ? (
        <Button
          onClick={() => ({ index: (i + 1) % n })}
          colors={{ containerColor: '#1D1D1B', contentColor: '#FFFFFF' }}
          contentPadding={{ start: 16, top: 10, end: 16, bottom: 10 }}
          modifiers={[fillMaxSize()]}
        >
          {body}
        </Button>
      ) : (
        <Box modifiers={[fillMaxSize(), paddingAll(14)]}>{body}</Box>
      )}
    </Box>
  );
};

export default createWidget('VehicleWidget', VehicleWidget, { cars: [], index: 0 });
