-- M-039 has one ride. Deleting it from the sheet removes the member's only record there.
-- step: before
SELECT 'M-039' AS member_id,
    (SELECT count(*) FROM normalization.ride_sheet WHERE member_id = 'M-039') AS in_sheet,
    (SELECT count(*) FROM normalization.members WHERE member_id = 'M-039') AS in_members;
-- step: delete
DELETE FROM normalization.ride_sheet WHERE member_id = 'M-039';
-- step: after
SELECT 'M-039' AS member_id,
    (SELECT count(*) FROM normalization.ride_sheet WHERE member_id = 'M-039') AS in_sheet,
    (SELECT count(*) FROM normalization.members WHERE member_id = 'M-039') AS in_members;
