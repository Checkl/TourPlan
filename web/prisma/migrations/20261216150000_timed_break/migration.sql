-- Zeitspiele: Das Zeitfenster entspricht ab jetzt genau der Spielzeit, die
-- Pause zwischen den Spielen steht in "breakMinutes". Bisherige Zeitfenster,
-- die länger als die Spielzeit waren, werden in Pause umgerechnet, damit
-- sich die Anstoßzeiten bestehender Spielpläne nicht verschieben.
UPDATE "Tournament"
SET
  "breakMinutes" = LEAST(120, "breakMinutes" + GREATEST(0, "matchSlotMinutes" - ("matchFormat"->>'minutes')::int)),
  "matchSlotMinutes" = ("matchFormat"->>'minutes')::int
WHERE "matchFormat"->>'type' = 'TIMED';
