# Localization editorial guide

Rust Signal uses American English and natural Russian. Keep the game’s established names and tone, not word-for-word translation. UI and combat cues should be brief, actionable and easy to scan; dialogue may be colloquial and character-specific. Website guides address the player consistently and explain concrete actions. Avoid marketing clichés and unnecessary repetition.

## Terminology

| Russian | English |
| --- | --- |
| Искра | Spark |
| Гром | Thunder |
| Маяк-13 | Beacon-13 |
| Бастион «Север» | Northern Bastion |
| пра-передатчик | prime transmitter |
| односторонняя платформа | one-way platform |
| термоконтур | heating circuit |
| таблица лидеров | leaderboard |
| перекат | roll |

Keep names, control labels, numerical values, thresholds and combat terminology consistent with the implementation. For example, Thunder's grenade radius is 25% larger, not its damage; Spark's longer invulnerability window is distinct from roll duration. Check source code before editing gameplay claims.

The Russian source strings remain stable lookup keys. Edit presentation in the language catalogs; preserve every interpolation marker and existing URL. Never translate save keys, API identifiers, asset paths or controls. Build both locales and run localization and browser regression tests.

## Editorial references

- IGDA localization guidance and context-aware quality assurance.
- Microsoft Writing Style Guide: concise, actionable UI copy.
- KONAMI English game descriptions: established run-and-gun terminology.
- Gramota.ru: Russian punctuation, quotation marks and typography.

External references guide style, not the game's fictional content. Editorial review is AI-assisted; independent native-speaker linguistic QA is a separate step.
