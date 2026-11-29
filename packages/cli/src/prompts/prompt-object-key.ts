import { hint } from '../domain/formatting/index.js';
import { input } from '@inquirer/prompts';
import { transformObjectKeyUserInput } from './transform-object-key-user-input.js';
import { validateNotEmpty } from './validate-not-empty.js';

/**
 * Ask for a name that becomes a key in some object in config
 */
export async function promptObjectKey({
  message,
  validate,
}: {
  message: string;
  validate?: (value: string) => string | boolean;
}): Promise<string> {
  const answer = await input({
    message: `${message} ${hint('(letters, numbers, "-", "_", "."; spaces become "-")')}`,
    required: true,
    transformer: transformObjectKeyUserInput,
    validate: (rawValue) => {
      const value = transformObjectKeyUserInput(rawValue);

      const notEmpty = validateNotEmpty(value);

      if (notEmpty !== true) {
        return notEmpty;
      }

      return validate ? validate(value) : true;
    },
  });

  return transformObjectKeyUserInput(answer);
}
