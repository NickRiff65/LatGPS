import type { VehicleWidgetProps } from './types';

/** Web y otras plataformas: no hay widget. iPhone y Android usan VehicleWidget.ios / .android. */
const VehicleWidget: { updateSnapshot: (p: VehicleWidgetProps) => void } | undefined = undefined;
export default VehicleWidget;
