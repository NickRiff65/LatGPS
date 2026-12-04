import { fireEvent, render, screen } from '@testing-library/react-native';

import { ThemeProvider } from '@/theme';
import { Toggle } from '../Toggle';

describe('Toggle', () => {
  it('expone rol y estado para lectores de pantalla y cambia al tocar', async () => {
    const onChange = jest.fn();
    await render(
      <ThemeProvider>
        <Toggle label="Exceso de velocidad" value={false} onChange={onChange} />
      </ThemeProvider>,
    );
    const sw = screen.getByRole('switch', { name: 'Exceso de velocidad' });
    expect(sw.props.accessibilityState).toEqual(expect.objectContaining({ checked: false }));
    fireEvent.press(sw);
    expect(onChange).toHaveBeenCalledWith(true);
  });
});
