import type {
	IAuthenticateGeneric,
	ICredentialTestRequest,
	ICredentialType,
	INodeProperties,
} from 'n8n-workflow';
import { RECALL_REGIONS, RECALL_REGION_LABELS } from '../domain/BaseUrl';

export class RecallAiApi implements ICredentialType {
	public readonly name = 'recallAiApi';
	public readonly displayName = 'Recall.ai API';
	public readonly documentationUrl = 'https://docs.recall.ai/reference/authentication';

	public readonly properties: INodeProperties[] = [
		{
			displayName: 'Region',
			name: 'region',
			type: 'options',
			default: 'us-west-2',
			required: true,
			description:
				'Recall.ai workspace deployment region. API keys and resources are strictly region-local.',
			options: [
				...RECALL_REGIONS.map((region) => ({
					name: RECALL_REGION_LABELS[region],
					value: region,
				})),
				{
					name: 'Custom Base URL',
					value: 'custom',
				},
			],
		},
		{
			displayName: 'Custom Base URL',
			name: 'customBaseUrl',
			type: 'string',
			default: '',
			required: true,
			placeholder: 'https://us-west-2.recall.ai',
			description:
				'Custom HTTPS Recall.ai base URL (HTTP is permitted only for loopback hosts such as http://127.0.0.1)',
			displayOptions: {
				show: {
					region: ['custom'],
				},
			},
		},
		{
			displayName: 'API Key',
			name: 'apiKey',
			type: 'string',
			typeOptions: {
				password: true,
			},
			default: '',
			required: true,
			description:
				'Workspace-scoped Recall.ai API key (raw token without the "Token " prefix; sent via Authorization: Token header)',
		},
	];

	public readonly authenticate: IAuthenticateGeneric = {
		type: 'generic',
		properties: {
			headers: {
				Authorization: '=Token {{$credentials.apiKey}}',
			},
		},
	};

	public readonly test: ICredentialTestRequest = {
		request: {
			baseURL:
				'={{ $credentials.region === "custom" ? $credentials.customBaseUrl.replace(/\\/+$/, "") : "https://" + $credentials.region + ".recall.ai" }}',
			url: '/api/v1/bot/',
			method: 'GET',
			qs: {
				page: 1,
			},
		},
	};
}
