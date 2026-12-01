SELECT wait_event_type, wait_event, state
FROM pg_stat_activity
WHERE application_name = 'sender-b';
