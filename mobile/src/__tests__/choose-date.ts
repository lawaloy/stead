import { fireEvent, screen } from '@testing-library/react-native';

const escapeLabel = (label: string) =>
  label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export async function chooseDate(label: string, iso: string) {
  await fireEvent.press(screen.getByLabelText(label));
  const targetYear = Number(iso.slice(0, 4));
  const targetMonth = iso.slice(0, 7);
  for (let step = 0; step < 120; step += 1) {
    const day = screen.queryByLabelText(`${label} ${iso}`);
    if (day) {
      await fireEvent.press(day);
      return;
    }
    const heading = screen.getByLabelText(
      new RegExp(`^${escapeLabel(label)} month `),
    );
    const shown = String(heading.props.accessibilityLabel).slice(-7);
    const shownYear = Number(shown.slice(0, 4));
    if (shownYear < targetYear) {
      await fireEvent.press(screen.getByLabelText(`${label} next year`));
    } else if (shownYear > targetYear) {
      await fireEvent.press(screen.getByLabelText(`${label} previous year`));
    } else if (shown < targetMonth) {
      await fireEvent.press(screen.getByLabelText(`${label} next month`));
    } else {
      await fireEvent.press(screen.getByLabelText(`${label} previous month`));
    }
  }
  throw new Error(`Could not choose ${iso} for ${label}`);
}
