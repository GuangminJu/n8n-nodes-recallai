import type { INodeProperties } from 'n8n-workflow';

export const recallAiProperties: INodeProperties[] = [
	{
		displayName: 'Resource',
		name: 'resource',
		type: 'options',
		noDataExpression: true,
		options: [
			{
				name: 'Bot',
				value: 'bot',
				description: 'Create, inspect, list, and remove Recall.ai meeting bots',
			},
			{
				name: 'Recording',
				value: 'recording',
				description: 'Start, stop, pause, and resume live bot recordings',
			},
			{
				name: 'Transcript',
				value: 'transcript',
				description: 'Create asynchronous transcripts and retrieve transcript artifacts',
			},
			{
				name: 'Calendar Event Bot',
				value: 'calendarEventBot',
				description: 'Schedule or unschedule bots on Calendar V2 events',
			},
		],
		default: 'bot',
	},

	// ---------------------------------------------------------------------------
	// Bot operations
	// ---------------------------------------------------------------------------
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: {
			show: {
				resource: ['bot'],
			},
		},
		options: [
			{
				name: 'Create',
				value: 'create',
				action: 'Create a meeting bot',
				description: 'Create an ad-hoc or scheduled bot to join a meeting (POST /api/v1/bot/)',
			},
			{
				name: 'Get',
				value: 'get',
				action: 'Get a bot',
				description: 'Retrieve a bot by ID (GET /api/v1/bot/{id}/)',
			},
			{
				name: 'List',
				value: 'list',
				action: 'List bots',
				description: 'List workspace bots with optional filters (GET /api/v1/bot/)',
			},
			{
				name: 'Remove',
				value: 'remove',
				action: 'Remove a bot',
				description:
					'Remove an active bot from a call (POST /leave_call/) or delete an unjoined scheduled bot (DELETE)',
			},
		],
		default: 'create',
	},

	// Bot: Create
	{
		displayName: 'Meeting URL',
		name: 'meetingUrl',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'https://meet.google.com/abc-defg-hij',
		description: 'Meeting join URL (Zoom, Google Meet, Microsoft Teams, Webex, etc.)',
		displayOptions: {
			show: {
				resource: ['bot'],
				operation: ['create'],
			},
		},
	},
	{
		displayName: 'Bot Name',
		name: 'botName',
		type: 'string',
		default: '',
		placeholder: 'Meeting Notetaker',
		description: 'Optional display name shown for the bot in the meeting',
		displayOptions: {
			show: {
				resource: ['bot'],
				operation: ['create'],
			},
		},
	},
	{
		displayName: 'Join At (ISO 8601)',
		name: 'joinAt',
		type: 'string',
		default: '',
		placeholder: '2026-12-30T15:00:00Z',
		description:
			'Optional ISO-8601 UTC/offset timestamp to schedule the bot (>10 minutes ahead avoids ad-hoc 507 pool limits)',
		displayOptions: {
			show: {
				resource: ['bot'],
				operation: ['create'],
			},
		},
	},
	{
		displayName: 'Recording Config (JSON)',
		name: 'recordingConfigJson',
		type: 'json',
		default: '',
		placeholder: '{"transcript":{"provider":{"recallai_streaming":{}}}}',
		description: 'Optional Recall.ai recording_config JSON object',
		displayOptions: {
			show: {
				resource: ['bot'],
				operation: ['create'],
			},
		},
	},
	{
		displayName: 'Metadata (JSON)',
		name: 'metadataJson',
		type: 'json',
		default: '',
		placeholder: '{"customer_id":"acct_123"}',
		description: 'Optional string key-value metadata map attached to the bot',
		displayOptions: {
			show: {
				resource: ['bot'],
				operation: ['create'],
			},
		},
	},
	{
		displayName: 'Additional Body Fields (JSON)',
		name: 'additionalBodyJson',
		type: 'json',
		default: '',
		placeholder: '{"automatic_leave":{"waiting_room_timeout":600}}',
		description:
			'Optional additional BotRequest properties (e.g. automatic_leave, chat, zoom, google_meet, output_media)',
		displayOptions: {
			show: {
				resource: ['bot'],
				operation: ['create'],
			},
		},
	},

	// Bot: Get / Remove shared Bot ID
	{
		displayName: 'Bot ID',
		name: 'botId',
		type: 'string',
		required: true,
		default: '',
		placeholder: '3fa85f64-5717-4562-b3fc-2c963f66afa6',
		description: 'UUID identifying the Recall.ai bot',
		displayOptions: {
			show: {
				resource: ['bot'],
				operation: ['get', 'remove'],
			},
		},
	},
	{
		displayName: 'Remove Mode',
		name: 'removeMode',
		type: 'options',
		required: true,
		default: 'leaveCall',
		description: 'Choose whether to eject an active bot from a live call or delete an unjoined scheduled bot',
		options: [
			{
				name: 'Leave Active Call (POST /leave_call/)',
				value: 'leaveCall',
				description: 'Irreversibly remove an active bot currently in a meeting',
			},
			{
				name: 'Delete Scheduled Bot (DELETE /bot/{id}/)',
				value: 'deleteScheduled',
				description: 'Delete a scheduled bot that has not yet joined a call (HTTP 204)',
			},
		],
		displayOptions: {
			show: {
				resource: ['bot'],
				operation: ['remove'],
			},
		},
	},

	// Bot: List filters
	{
		displayName: 'Filters',
		name: 'botListFilters',
		type: 'collection',
		placeholder: 'Add Filter',
		default: {},
		displayOptions: {
			show: {
				resource: ['bot'],
				operation: ['list'],
			},
		},
		options: [
			{
				displayName: 'Meeting URL',
				name: 'meetingUrl',
				type: 'string',
				default: '',
				description: 'Filter bots matching a specific meeting URL',
			},
			{
				displayName: 'Status',
				name: 'status',
				type: 'string',
				default: '',
				placeholder: 'in_call_recording,done',
				description: 'Comma-separated bot status codes to filter by',
			},
			{
				displayName: 'Platform',
				name: 'platform',
				type: 'string',
				default: '',
				placeholder: 'zoom,google_meet',
				description: 'Comma-separated meeting platforms to filter by',
			},
			{
				displayName: 'Join At After (ISO 8601)',
				name: 'joinAtAfter',
				type: 'string',
				default: '',
				placeholder: '2026-12-01T00:00:00Z',
				description: 'Filter bots scheduled to join after this ISO-8601 timestamp',
			},
			{
				displayName: 'Join At Before (ISO 8601)',
				name: 'joinAtBefore',
				type: 'string',
				default: '',
				placeholder: '2026-12-31T23:59:59Z',
				description: 'Filter bots scheduled to join before this ISO-8601 timestamp',
			},
			{
				displayName: 'Page',
				name: 'page',
				type: 'number',
				typeOptions: {
					minValue: 1,
					numberPrecision: 0,
				},
				default: 1,
				description: '1-based page number for paginated listing',
			},
			{
				displayName: 'Use Cursor',
				name: 'useCursor',
				type: 'string',
				default: '',
				description: 'Optional Recall.ai use_cursor query parameter',
			},
			{
				displayName: 'Metadata Filters (JSON)',
				name: 'metadataFiltersJson',
				type: 'json',
				default: '',
				placeholder: '{"customer_id":"acct_123"}',
				description: 'String key-value map serialized as metadata__<key>=<value> query parameters',
			},
		],
	},

	// ---------------------------------------------------------------------------
	// Recording operations
	// ---------------------------------------------------------------------------
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: {
			show: {
				resource: ['recording'],
			},
		},
		options: [
			{
				name: 'Start',
				value: 'start',
				action: 'Start recording',
				description: 'Start or restart recording for a bot (POST /api/v1/bot/{id}/start_recording/)',
			},
			{
				name: 'Stop',
				value: 'stop',
				action: 'Stop recording',
				description: 'End the current recording for a bot (POST /api/v1/bot/{id}/stop_recording/)',
			},
			{
				name: 'Pause',
				value: 'pause',
				action: 'Pause recording',
				description: 'Pause the active recording for a bot (POST /api/v1/bot/{id}/pause_recording/)',
			},
			{
				name: 'Resume',
				value: 'resume',
				action: 'Resume recording',
				description: 'Resume a paused recording for a bot (POST /api/v1/bot/{id}/resume_recording/)',
			},
		],
		default: 'start',
	},
	{
		displayName: 'Bot ID',
		name: 'recordingBotId',
		type: 'string',
		required: true,
		default: '',
		placeholder: '3fa85f64-5717-4562-b3fc-2c963f66afa6',
		description: 'UUID identifying the active Recall.ai bot',
		displayOptions: {
			show: {
				resource: ['recording'],
			},
		},
	},
	{
		displayName: 'Recording Config (JSON)',
		name: 'startRecordingConfigJson',
		type: 'json',
		default: '',
		placeholder: '{"transcript":{"provider":{"recallai_streaming":{}}}}',
		description:
			'Optional BotRecordingConfigRequest JSON body passed to POST /api/v1/bot/{id}/start_recording/',
		displayOptions: {
			show: {
				resource: ['recording'],
				operation: ['start'],
			},
		},
	},

	// ---------------------------------------------------------------------------
	// Transcript operations
	// ---------------------------------------------------------------------------
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: {
			show: {
				resource: ['transcript'],
			},
		},
		options: [
			{
				name: 'Create',
				value: 'create',
				action: 'Create an async transcript',
				description:
					'Trigger asynchronous transcription on a completed recording (POST /api/v1/recording/{id}/create_transcript/)',
			},
			{
				name: 'Get',
				value: 'get',
				action: 'Get a transcript',
				description: 'Retrieve a transcript artifact by ID (GET /api/v1/transcript/{id}/)',
			},
		],
		default: 'create',
	},
	{
		displayName: 'Recording ID',
		name: 'recordingId',
		type: 'string',
		required: true,
		default: '',
		placeholder: '9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d',
		description: 'UUID of the recording to transcribe',
		displayOptions: {
			show: {
				resource: ['transcript'],
				operation: ['create'],
			},
		},
	},
	{
		displayName: 'Provider Mode',
		name: 'providerPreset',
		type: 'options',
		default: 'recallai_async',
		description: 'Choose the built-in Recall.ai async provider or supply a custom provider JSON object',
		options: [
			{
				name: 'Recall.ai Async (Default)',
				value: 'recallai_async',
			},
			{
				name: 'Custom Provider JSON',
				value: 'customJson',
			},
		],
		displayOptions: {
			show: {
				resource: ['transcript'],
				operation: ['create'],
			},
		},
	},
	{
		displayName: 'Language Code',
		name: 'languageCode',
		type: 'string',
		default: '',
		placeholder: 'en',
		description: 'Optional BCP-47 / ISO language code for recallai_async (leave blank for auto)',
		displayOptions: {
			show: {
				resource: ['transcript'],
				operation: ['create'],
				providerPreset: ['recallai_async'],
			},
		},
	},
	{
		displayName: 'Provider (JSON)',
		name: 'providerJson',
		type: 'json',
		required: true,
		default: '{"recallai_async":{"language_code":"en"}}',
		description:
			'Required Recall.ai transcription provider object (e.g. {"recallai_async":{}} or {"deepgram_async":{}})',
		displayOptions: {
			show: {
				resource: ['transcript'],
				operation: ['create'],
				providerPreset: ['customJson'],
			},
		},
	},
	{
		displayName: 'Diarization (JSON)',
		name: 'diarizationJson',
		type: 'json',
		default: '',
		placeholder: '{"use_separate_streams_when_available":true}',
		description: 'Optional diarization settings object',
		displayOptions: {
			show: {
				resource: ['transcript'],
				operation: ['create'],
			},
		},
	},
	{
		displayName: 'Metadata (JSON)',
		name: 'transcriptMetadataJson',
		type: 'json',
		default: '',
		placeholder: '{"pipeline":"post-call-summary"}',
		description: 'Optional string key-value metadata map attached to the transcript artifact',
		displayOptions: {
			show: {
				resource: ['transcript'],
				operation: ['create'],
			},
		},
	},
	{
		displayName: 'Transcript ID',
		name: 'transcriptId',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'c56a4180-65aa-42ec-a945-5fd21dec0538',
		description: 'UUID identifying the transcript artifact',
		displayOptions: {
			show: {
				resource: ['transcript'],
				operation: ['get'],
			},
		},
	},

	// ---------------------------------------------------------------------------
	// Calendar Event Bot operations (Calendar V2)
	// ---------------------------------------------------------------------------
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: {
			show: {
				resource: ['calendarEventBot'],
			},
		},
		options: [
			{
				name: 'Schedule',
				value: 'schedule',
				action: 'Schedule a bot for a calendar event',
				description:
					'Schedule or update a bot on a Calendar V2 event (POST /api/v2/calendar-events/{id}/bot/)',
			},
			{
				name: 'Unschedule',
				value: 'unschedule',
				action: 'Unschedule a bot from a calendar event',
				description:
					'Remove a scheduled bot from a Calendar V2 event (DELETE /api/v2/calendar-events/{id}/bot/)',
			},
		],
		default: 'schedule',
	},
	{
		displayName: 'Calendar Event ID',
		name: 'calendarEventId',
		type: 'string',
		required: true,
		default: '',
		placeholder: '7c9e6679-7425-40de-944b-e07fc1f90ae7',
		description: 'UUID identifying the Recall.ai Calendar V2 event',
		displayOptions: {
			show: {
				resource: ['calendarEventBot'],
			},
		},
	},
	{
		displayName: 'Deduplication Key',
		name: 'deduplicationKey',
		type: 'string',
		required: true,
		default: '',
		placeholder: '2026-12-30T15:00:00Z-https://meet.google.com/abc-defg-hij',
		description:
			'Key (1-2000 chars) used by Recall.ai to deduplicate bots across shared calendar events',
		displayOptions: {
			show: {
				resource: ['calendarEventBot'],
				operation: ['schedule'],
			},
		},
	},
	{
		displayName: 'Bot Config (JSON)',
		name: 'botConfigJson',
		type: 'json',
		default: '{}',
		placeholder: '{"bot_name":"Team Notetaker","recording_config":{"transcript":{"provider":{"recallai_streaming":{}}}}}',
		description:
			'Bot configuration JSON object (meeting_url and join_at are auto-populated from the calendar event)',
		displayOptions: {
			show: {
				resource: ['calendarEventBot'],
				operation: ['schedule'],
			},
		},
	},
];
