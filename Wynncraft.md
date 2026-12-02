Complete Wynncraft damage, defence, skill points and identification guide
This guide covers the Wynncraft combat system: how weapon damage becomes actual damage, how spell damage is calculated, how DPS works, how defence reduces incoming damage, what all five skill points do, and what every identification (ID) does.

The information is based primarily on the official Wynncraft Wiki – Identifications and Skill Points pages.

1. The damage system
Wynncraft has six damage types.










Earth – Earth damage











Thunder – Thunder damage











Water – Water damage











Fire – Fire damage











Air – Air damage

N

Neutral – Damage that does not belong to an element


An attack can contain multiple damage types simultaneously.

For example, a weapon might deal:
Damage type	Damage
Neutral	100
Earth	50
Thunder	150
Water	0
Fire	0
Air	100
Total	400

This means the target's elemental defences can affect different parts of the same attack differently.
1.1 Main attack versus spell damage
There are two important damage categories.

Main Attack Damage
- Damage from your normal weapon attack.
- Depends on weapon damage, attack speed, damage IDs, skill points and attack modifiers.
- Can trigger critical hits through Dexterity.
Spell Damage
- Damage from class abilities.
- Uses the weapon's base DPS as its starting point.
- Depends on the spell's damage multiplier, spell damage IDs, elemental damage IDs, skill points and other modifiers.
Do not confuse weapon DPS with the damage of an individual spell.

A weapon with 1,000 base DPS does not automatically make every spell deal 1,000 damage.

2. Weapon damage and DPS
Every weapon has a base damage range and attack speed.

Attack speed determines how many attacks you can perform per second.
Attack speed	Attacks per second
Super Slow	0.51
Very Slow	0.83
Slow	1.50
Normal	2.05
Fast	2.50
Very Fast	3.10
Super Fast	4.30

Source: 
Official Wynncraft Wiki

DPS calculation
The basic relationship is:
\[
DPS = AverageHitDamage \times AttacksPerSecond
\]

For example:
- Average weapon hit: 1,000
- Attack speed: Fast (2.5 attacks/second)
\[
1000 \times 2.5 = 2500 DPS
\]

This is theoretical average damage per second before considering misses, enemy defence and other combat conditions.

Important: Wynncraft's weapon base DPS and its individual main-attack hit damage are different concepts. Spell calculations commonly use base DPS, while main attacks use weapon damage and attack multipliers.

Weapon damage may be split between Neutral and one or more elemental types. The average damage for each type is the midpoint of its minimum and maximum values. Neutral damage has no elemental type, while elemental portions are affected by the corresponding elemental bonuses and defences. Strength boosts all damage, so it also affects Neutral damage; the matching skill point adds its bonus to its own elemental portion. A weapon can contain both Neutral and elemental damage; do not treat all of its damage as one element.

The calculator shows the equipped weapon's base damage split and uses those proportions when estimating main-attack damage. Pin a different weapon from the Items view to update the estimate. The spell estimate uses the entered coefficient, casts per second, and selected element; it is intentionally simpler because class-specific spell conversions are not modeled. The build view also lists offensive identifications and the estimated damage contribution of relevant gear-granted skill points.

Sources: [Wynncraft Wiki — Weapons](https://wynncraft.wiki.gg/wiki/Weapons), [Wynncraft Wiki — Elements](https://wynncraft.wiki.gg/wiki/Elements), and [Wynncraft Wiki — Skill Points](https://wynncraft.wiki.gg/wiki/Skill_Points).

3. How spell damage is calculated
This is particularly important for Archer, because Arrow Storm, Bomb Arrow, Escape and other abilities have different spell multipliers.

The general calculation structure is:
\[
\text{Spell Damage}
=
\text{Weapon Base DPS}
\times
\text{Spell Multiplier}
\times
\text{Damage Modifiers}
+
\text{Applicable Raw Damage}
\]

This is a conceptual formula, not a complete replacement for the game's internal damage calculation.
Example
Suppose:
Variable	Value
Weapon base DPS	1,000
Spell multiplier	200%
Spell Damage ID	+50%
Raw Spell Damage	+100

Simplified calculation:
\[
1000 \times 2.0 \times 1.5 + 100
\]

\[
= 3100
\]

This is before accounting for elemental conversion, skill-point effects, enemy defence and other spell-specific modifiers.
Raw versus percentage damage
These are two very different IDs.

Spell Damage %

Increases damage based on weapon base DPS.

Raw Spell Damage

Adds a fixed damage amount, subject to the applicable attack multiplier and damage conversion.

The same distinction applies to Main Attack Damage.

For example, +100 Raw Spell Damage is not the same as +100% Spell Damage.

Source: 
Official Wynncraft Wiki+1


4. The five skill points
There are five skill points. Each one has a different combat purpose.

You can allocate points manually and receive additional points through equipment IDs.

The manual allocation limit is 100 per skill. Equipment can raise the final value to 150.
Strength (STR)
Earth

- Increases all damage dealt.
- Increases Earth damage.
- At 150 points, gives approximately +80.8% damage.
- Does not provide critical-hit chance.

Dexterity (DEX)
Thunder

- Increases critical-hit chance.
- Critical hits deal double damage before additional critical damage modifiers.
- Increases Thunder damage.
- At 150 points, gives approximately +80.8% Thunder damage.
- Dexterity's critical-hit damage bonus is separate from its Thunder damage bonus.

Intelligence (INT)
Water

- Reduces spell mana costs.
- Increases maximum mana.
- Increases Water damage.
- At 150 points, gives +80.8% Water damage and maximum mana.
- Spell cost reduction reaches 50% at 150 points.

Defence (DEF)
Fire

- Reduces incoming damage.
- Increases Fire damage.
- At 150 points, gives 70% damage reduction against applicable hits.
- The Fire damage bonus also reaches 70%.

Agility (AGI)
Air

- Increases the chance to dodge incoming attacks.
- A successful dodge reduces the hit's damage by 90%.
- Increases Air damage.
- At 150 points, gives approximately 76.8% dodge chance and Air damage bonus.


Official Wynncraft Wiki+2
4.1 Skill-point scaling
Skill points use diminishing returns.

This means every additional point becomes less effective as you invest more points.
Skill points	STR/DEX/INT bonus
0	0%
25	Approximately 23.8%
50	Approximately 40%
75	Approximately 53%
100	Approximately 65%
125	Approximately 74%
150	80.8%

These are approximate values.

Defence and Agility use their own scaled values.
Skill	Maximum effect at 150
Strength	+80.8% damage
Dexterity	+80.8% Thunder damage
Intelligence	+80.8% Water damage
Defence	70% Fire damage / damage reduction
Agility	76.8% Air damage / dodge

Source: Official Skill Point scaling table.
4.2 How Strength and Dexterity interact
An important distinction:

Strength increases the damage of your attacks, while Dexterity provides the critical-hit chance.

For example, with 150 Strength and 150 Dexterity:
\[
100 \times (1+0.808+1)
\]

\[
=280.8
\]

A 100-damage attack can therefore deal approximately 280.8 damage on a critical hit, assuming it is not affected by other modifiers.

It is not:
\[
100 \times 1.808 \times 2
\]

That would incorrectly multiply the Strength bonus twice.

Thunder damage from Dexterity is an additional separate multiplier when the attack contains Thunder damage.

Source: 
Official Wynncraft Wiki


5. Defence: how you reduce incoming damage
Wynncraft has two important defensive systems:
1. Defence skill points.
2. Elemental Defence IDs.
They are not the same thing.
5.1 Defence skill points
Defence reduces incoming damage from hits.

For example, at 100 Defence points, the damage reduction is approximately 65%.

If an enemy hits you for 1,000 damage:
\[
1000 \times (1-0.65)=350
\]

You receive approximately 350 damage.

At 150 Defence:
\[
1000 \times (1-0.70)=300
\]

You receive approximately 300 damage.
5.2 Agility dodge
Agility works differently.

It gives you a chance to dodge an incoming hit.

A successful dodge reduces the damage by 90%.

Example:
\[
1000 \times 0.10=100
\]

You receive 100 damage.

Important: Defence and Agility do not combine their reductions on a successfully dodged hit. The dodge reduction replaces the normal Defence reduction for that hit.
5.3 Elemental Defence
You can also get elemental defence from equipment.

There are six relevant categories:
Identification	Protects against
Earth Defence	Earth damage
Thunder Defence	Thunder damage
Water Defence	Water damage
Fire Defence	Fire damage
Air Defence	Air damage
Elemental Defence	All five elemental types

Elemental defence works as a flat damage reduction, not simply as a percentage reduction.

For example:
- Incoming Thunder damage: 1,000
- Your Thunder Defence: 150
\[
1000-150=850
\]

You receive 850 Thunder damage before other applicable modifiers.
Percentage elemental defence
Elemental Defence % modifies your elemental defence values.

For example, if you have:
- 100 Thunder Defence
- +50% Elemental Defence
Then:
\[
100 \times 1.5=150
\]

Your Thunder Defence becomes 150.

Elemental defence is applied late in the damage calculation. Negative elemental defence can increase damage taken, and the extra damage from negative elemental defence is not reduced by the Defence skill point.

Source: 
Official Wynncraft Wiki+1

5.4 Effective health (EHP)
EHP is the amount of incoming damage you can theoretically withstand before dying.

For simple percentage damage reduction:
\[
EHP=\frac{Health}{1-DamageReduction}
\]

Example:
- Health: 10,000
- Defence reduction: 70%
\[
EHP=\frac{10000}{0.30}
\]

\[
=33,333.33
\]

This does not include Agility, elemental defence, healing, shields or other defensive effects.

6. Every standard identification (ID)
Identifications are bonuses found on weapons, armour, accessories and other sources.

They can be positive or negative.

Equipment IDs are accumulated while their respective equipment is active. Weapon IDs generally require you to hold the weapon.

There are several categories.
6.1 Skill point IDs
ID	Effect
Strength	Adds or removes Strength points
Dexterity	Adds or removes Dexterity points
Intelligence	Adds or removes Intelligence points
Defence	Adds or removes Defence points
Agility	Adds or removes Agility points

These IDs can improve your damage and defence indirectly by increasing your skill-point bonuses.
6.2 Damage IDs
ID	Effect
Main Attack Damage %	Increases main attack damage based on weapon base damage
Raw Main Attack Damage	Adds a fixed amount to main attack damage
Spell Damage %	Increases spell damage based on weapon base DPS
Raw Spell Damage	Adds a fixed amount to spell damage
Earth Damage %	Increases Earth damage
Thunder Damage %	Increases Thunder damage
Water Damage %	Increases Water damage
Fire Damage %	Increases Fire damage
Air Damage %	Increases Air damage
Elemental Damage %	Increases elemental damage
Raw Neutral Main Attack Damage	Adds fixed Neutral main attack damage
Raw Neutral Spell Damage	Adds fixed Neutral spell damage
Raw Elemental Main Attack Damage	Adds fixed elemental main attack damage
Raw Elemental Spell Damage	Adds fixed elemental spell damage
Raw Earth Main Attack Damage	Adds fixed Earth main attack damage
Raw Thunder Main Attack Damage	Adds fixed Thunder main attack damage
Raw Fire Main Attack Damage	Adds fixed Fire main attack damage
Raw Air Main Attack Damage	Adds fixed Air main attack damage
Raw Earth Spell Damage	Adds fixed Earth spell damage
Raw Thunder Spell Damage	Adds fixed Thunder spell damage
Raw Fire Spell Damage	Adds fixed Fire spell damage
Raw Water Spell Damage	Adds fixed Water spell damage
Raw Air Spell Damage	Adds fixed Air spell damage
Raw Earth Damage	Adds fixed Earth damage
Raw Thunder Damage	Adds fixed Thunder damage
Raw Water Damage	Adds fixed Water damage

The important distinction is that elemental IDs only improve their matching damage type, whereas general spell and main attack IDs affect their respective attack categories.

Some raw IDs only apply when the relevant damage multiplier has a matching conversion type or deals Neutral damage. Do not assume every raw ID affects every spell.
6.3 Critical and attack IDs
ID	Effect
Attack Speed	Changes your weapon's attack speed tier
Critical Damage Bonus	Increases damage dealt by critical hits
Main Attack Range	Changes main attack range
Knockback	Changes knockback strength

Attack speed has a direct impact on how many normal attacks you can perform per second.

It does not automatically increase the damage of an individual spell.
6.4 Defensive IDs
ID	Effect
Health	Adds maximum health
Earth Defence	Adds or modifies Earth defence
Thunder Defence	Adds or modifies Thunder defence
Water Defence	Adds or modifies Water defence
Fire Defence	Adds or modifies Fire defence
Air Defence	Adds or modifies Air defence
Elemental Defence	Modifies all elemental defences
Health Regen	Percentage-based health regeneration
Raw Health Regen	Adds a fixed amount of health regeneration

6.5 Mana and resource IDs
ID	Effect
Max Mana	Increases maximum mana
Mana Regen	Regenerates mana over time
Mana Steal	Gives mana when hitting enemies with main attacks
Life Steal	Restores health when hitting enemies with main attacks
Raw Spell Cost	Changes a particular spell's mana cost by a fixed amount
Percent Spell Cost	Changes a particular spell's mana cost by a percentage

Mana Regen vs Mana Steal
These are different.
- Mana Regen: passive mana recovery over time.
- Mana Steal: mana recovery triggered by hitting enemies with your main attack.
The same distinction applies to Health Regen and Life Steal.
6.6 Passive damage IDs
ID	Effect
Poison	Adds damage over time after damaging an enemy
Exploding	Gives a chance for enemies to explode on death, damaging nearby enemies
Thorns	Gives a chance to damage melee attackers
Reflection	Gives a chance to damage attackers using projectiles or spells
Stealing	Gives a chance for mobs to drop Emeralds when hit

Important details:
- Poison damage is calculated over three seconds.
- Poison cannot critically hit.
- Exploding activates on enemy death.
- Thorns and Reflection do not reduce the damage you receive.
- Thorns and Reflection have a maximum effective activation chance of 100%.
Source: 
Official Wynncraft Wiki+2

6.7 Movement IDs
ID	Effect
Walk Speed	Changes normal movement speed
Sprint	Changes maximum sprint duration
Sprint Regen	Changes sprint regeneration
Jump Height	Increases jump height

Walk Speed has a maximum effective bonus of +400%.
6.8 Experience, loot and professions
ID	Effect
XP Bonus	Increases combat XP gained from mobs and dungeons
Loot Bonus	Increases chances of finding items and other drops
Loot Quality	Improves chances of rarer loot
Gather XP Bonus	Increases gathering profession XP
Gather Speed	Increases gathering speed

Loot Bonus and Loot Quality are not the same thing:
- Loot Bonus affects how much loot you obtain.
- Loot Quality affects the chances of obtaining rarer loot.

7. Element-specific damage IDs
There are additional IDs that specifically affect your main attacks or spells using particular elements.

These are important when building an elemental damage setup.
ID	Main attack	Spells
Earth Main Attack Damage %	Yes	No
Thunder Main Attack Damage %	Yes	No
Water Main Attack Damage %	Yes	No
Fire Main Attack Damage %	Yes	No
Air Main Attack Damage %	Yes	No
Earth Spell Damage %	No	Yes
Thunder Spell Damage %	No	Yes
Water Spell Damage %	No	Yes
Fire Spell Damage %	No	Yes
Air Spell Damage %	No	Yes
Elemental Spell Damage %	No	Yes

There are also raw versions of the individual elemental damage IDs, as described in the previous section.

Example:

If your Archer build deals 70% Thunder and 30% Air damage, then:
- Thunder Damage % increases the Thunder portion.
- Air Damage % increases the Air portion.
- Spell Damage % increases the spell damage category.
- Thunder Spell Damage % specifically increases Thunder spell damage.
- Raw Thunder Spell Damage adds fixed Thunder spell damage where applicable.
This is why a build with several compatible damage IDs can perform differently from a build with one large general damage ID.

8. Spell cost IDs – all four spells
Wynncraft has separate spell cost IDs for each spell slot.
ID	What it modifies
1st Spell Cost	First spell
2nd Spell Cost	Second spell
3rd Spell Cost	Third spell
4th Spell Cost	Fourth spell

Each spell slot can have two types of cost identification:
- Raw Spell Cost: adds or subtracts a fixed amount of mana.
- % Spell Cost: changes mana cost by a percentage.
For example, Archer's first spell has its own cost IDs, independent of the second, third and fourth spells.
Mana cost calculation order
1. Determine the spell's base mana cost.
2. Apply Intelligence reduction.
3. Apply raw spell cost modifications.
4. Apply percentage spell cost modifications.
5. Apply the minimum mana cost restriction.
The normal minimum spell cost is 1 mana.

Source: 
Official Wynncraft Wiki+1


9. Attack speed and damage
Attack speed is particularly important for melee builds and mana/life steal builds.

The seven attack speed tiers are:
Tier	Hits per second
Super Slow	0.51
Very Slow	0.83
Slow	1.50
Normal	2.05
Fast	2.50
Very Fast	3.10
Super Fast	4.30

An Attack Speed ID moves your weapon up or down this list.

For example:
- Fast weapon.
- +1 Attack Speed tier.
- Result: Very Fast.
The speed is capped at Super Fast and Super Slow.

Source: 
Official Wynncraft Wiki


10. Major Identifications (Major IDs)
Major IDs are special abilities attached to particular items.

Unlike normal IDs:
- They are not randomly rolled.
- They are specific to certain items.
- They can fundamentally change how an ability works.
- Different Major IDs can work together.
- The same Major ID does not stack with itself.
Examples from the official wiki:
Major ID	Effect
Accretion Chain	Changes Mage Chain Lightning into a slower, rebounding attack with additional chains and a powerful Neutral explosion
Backstep	Makes Charge and Teleport travel backwards
Battlefield Brilliance	Changes Generalist's next main attack to deal quadruple damage, followed by a tactical retreat
Blazing Effigy	Converts Totem regeneration into additional Totem damage
Blinding Lights	Changes Ophanim orbs to orbit the Mage and deal increased damage
Bound by Blood	Increases Shadow Projection's teleport range, duration and launch strength
Brachiate	Increases Grappling Hook range and velocity
Brutal Blow	Changes Armour Breaker, increasing its damage and reducing its cooldown
Outbreak	Allows Poison to accumulate on Totems and be released through Uproot
Overwhelm	Makes Bash hit additional times
Paragon	Changes Shield Strike and Mantle of the Bovemist
Peaceful Effigy	Doubles Totem duration
Sublimation	Changes Totemic Shatter's healing and radius
Superconductor	Changes Chain Lightning into powerful lightning bolts
Tackle	Changes Flying Kick's knockback and Collision damage
Taunt	Reduces Provoke's cooldown
Temblor	Changes Bash's area and speed
Sun Eater	Adds effects when failing to backstab

This is a selection of Major IDs, not the complete current catalogue. The full catalogue is maintained on the official Identifications wiki page.

11. Important damage calculations explained
Here are the relationships you should remember when evaluating a Wynncraft build.
What you want to improve	IDs and stats to investigate
Main attack damage	Main Attack Damage %, Raw Main Attack Damage
Spell damage	Spell Damage %, Raw Spell Damage
Earth damage	Earth Damage %, Earth skill points
Thunder damage	Thunder Damage %, Dexterity
Water damage	Water Damage %, Intelligence
Fire damage	Fire Damage %, Defence
Air damage	Air Damage %, Agility
Critical damage	Dexterity, Critical Damage Bonus
Attack DPS	Main attack damage, Attack Speed
Spell DPS	Spell damage, spell multiplier, casting frequency
Mana sustainability	Intelligence, Mana Regen, Mana Steal
Health sustainability	Health Regen, Life Steal
Physical survivability	Defence, Agility, Health
Elemental survivability	Elemental Defence IDs

11.1 Common mistakes
1. Spell Damage % is not the same as Main Attack Damage %. They affect different attack categories.
2. Raw Spell Damage is not Spell Damage %. One adds damage; the other scales damage.
3. Dexterity is not simply a Thunder damage stat. It also increases critical-hit chance.
4. Intelligence does not give 80.8% spell cost reduction. Its maximum spell cost reduction is 50%.
5. Agility does not provide permanent damage reduction. It gives a chance to dodge.
6. Defence and elemental defence are different. One reduces incoming hit damage; the other reduces matching elemental damage.
7. Attack Speed does not automatically increase spell damage.
8. Poison does not critically hit.
9. More than 100% Thorns or Reflection does not increase their activation chance.
10. Weapon base DPS is not the same as individual spell damage.

12. Official references
These are the most useful pages for understanding the complete system.

Official Wynncraft Wiki


Identifications
All normal IDs, effects, Major IDs and identification mechanics.
Read wiki

Skill Points
Strength, Dexterity, Intelligence, Defence and Agility scaling.
Read wiki

Elements
Elemental damage and defence mechanics.
Read wiki

Damage and Spell IDs
Raw damage, percentage damage and spell damage.
Read wiki

Attack speed and mana mechanics
Attack speed tiers, spell costs and mana recovery.
Read wiki

One important limitation: The formulas in this guide explain the mechanics and relationships, but they are not a complete implementation of Wynncraft's internal damage engine. Spell-specific multipliers, ability-tree effects, powder conversions, enemy defence, attack modifiers and special interactions must be included to calculate exact in-game damage.

For exact damage calculations, the next useful step is to build a complete calculator that takes a weapon, its base damage, attack speed, skill points, all IDs, ability tree and target defences as inputs.
