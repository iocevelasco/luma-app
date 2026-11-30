import { copy } from '../../copy/es';
import { Button } from '../../ui';
import { GoogleLogo } from './GoogleLogo';

/** Botón claro con la "G", el mismo lugar y peso que el de Google en la web. */
export function GoogleButton({
  onPress,
  loading,
  label = copy.google.signIn,
}: {
  onPress: () => void;
  loading?: boolean;
  label?: string;
}) {
  return <Button variant="light" icon={<GoogleLogo />} label={label} loading={loading} onPress={onPress} />;
}
