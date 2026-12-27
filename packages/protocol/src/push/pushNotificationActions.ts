export const PUSH_NOTIFICATION_CATEGORY_IDS = {
  permissionRequestV1: 'halohive.permissionRequest.v1',
  userActionRequestV1: 'halohive.userActionRequest.v1',
  questionChoices1V1: 'halohive.questionChoices1.v1',
  questionChoices2V1: 'halohive.questionChoices2.v1',
  questionChoices3V1: 'halohive.questionChoices3.v1',
  questionTextV1: 'halohive.questionText.v1',
} as const;

export const PUSH_NOTIFICATION_ACTION_IDS = {
  permissionAllowV1: 'HALOHIVE_PERMISSION_ALLOW_V1',
  permissionDenyV1: 'HALOHIVE_PERMISSION_DENY_V1',
  userActionOpenV1: 'HALOHIVE_USER_ACTION_OPEN_V1',
  questionChoice1V1: 'HALOHIVE_QUESTION_CHOICE_1_V1',
  questionChoice2V1: 'HALOHIVE_QUESTION_CHOICE_2_V1',
  questionChoice3V1: 'HALOHIVE_QUESTION_CHOICE_3_V1',
  questionTextV1: 'HALOHIVE_QUESTION_TEXT_V1',
} as const;

export const PUSH_NOTIFICATION_ANDROID_CHANNEL_IDS = {
  defaultV1: 'default',
  permissionRequestsV1: 'halohive.permissionRequests.v1',
  userActionRequestsV1: 'halohive.userActionRequests.v1',
} as const;
