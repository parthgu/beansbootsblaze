import type { Dog, World } from './sim';

const TOY_NAME = { ball: 'ball', rope: 'rope', disc: 'frisbee', bone: 'bone' } as const;

/**
 * What a dog is up to, in a few words that finish the sentence "Last seen …".
 * Read off the same state machine that moves it, so it is always true.
 */
export function describe(dog: Dog, world: World): string {
  const toy = dog.carrying ?? dog.toy;
  const thing = toy ? `the ${TOY_NAME[toy.kind]}` : 'a toy';
  const friend = dog.buddy?.profile.name ?? 'somebody';

  switch (dog.state) {
    case 'idle':
      return 'standing around';
    case 'walk':
      return 'out on patrol';
    case 'sniff':
      return 'following a smell';
    case 'sit':
      return 'sitting very nicely';
    case 'lie':
      return 'having a lie down';
    case 'nap':
      return 'fast asleep';
    case 'drink':
      return 'at the water bowl';
    case 'pet':
      return 'being told how good they are';
    case 'beg':
      return `begging for ${thing}`;
    case 'wait':
      return 'waiting for a throw';
    case 'chase':
      return `going after ${thing}`;
    case 'carry':
      return `parading ${thing} about`;
    case 'chew':
      return `chewing ${thing}`;
    case 'tug':
      return `in a tug of war with ${friend}`;
    case 'tumble':
      return 'losing a tug of war';
    case 'pursue':
      return `chasing ${friend}`;
    case 'flee':
      return `being chased by ${friend}`;
    case 'tag':
      return 'playing tag';
    case 'invite':
      return `asking ${friend} to play`;
    case 'cheer':
      return 'cheering from the sidelines';
    case 'zoom':
      return 'doing zoomies';
    case 'alert':
      return 'hearing the doorbell';
    case 'door':
      return 'shouting at the front door';
    case 'doorCalm':
      return 'calming down, slowly';
    case 'held':
      return 'being carried';
    case 'drop':
      return 'coming in to land';
    case 'gawk':
      return 'watching a dog fly';
    case 'agility':
      return dog.course === 'tunnel' ? 'running the tunnel' : 'clearing the hurdle';
    case 'splash':
      return 'in the paddling pool';
    case 'dig':
      return 'digging in the sandpit';
    case 'rally':
      return world.rally?.kind === 'spray' ? 'shouting at the hydrant' : 'shouting at a squirrel';
    case 'flutter':
      return 'chasing a butterfly';
  }
}
