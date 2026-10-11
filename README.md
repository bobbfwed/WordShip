{
  "schemaVersion": 1,
  "purpose": "Proposed implementation defaults, not executable game code.",
  "engine": {
    "name": "phaser",
    "version": "4.2.1",
    "language": "TypeScript"
  },
  "mission": {
    "activeDurationMs": 240000,
    "clockPausedDuring": [
      "explicit_pause",
      "help",
      "background",
      "audio_recovery",
      "loading"
    ],
    "subjectWeights": {
      "words": 0.6,
      "phonics": 0.2,
      "math": 0.2
    },
    "plannedBlocks": [
      {
        "startMs": 0,
        "endMs": 72000,
        "subject": "words"
      },
      {
        "startMs": 72000,
        "endMs": 120000,
        "subject": "phonics"
      },
      {
        "startMs": 120000,
        "endMs": 192000,
        "subject": "words"
      },
      {
        "startMs": 192000,
        "endMs": 240000,
        "subject": "math"
      }
    ],
    "switchOnlyBetweenQuestions": true,
    "missingContentAction": "show_preflight_choice_do_not_silently_disable"
  },
  "display": {
    "logicalWidth": 720,
    "logicalHeight": 1280,
    "minimumAnswerFontCssPx": 24,
    "minimumTouchTargetCssPx": 44,
    "initialChoices": 2,
    "maxChoices": 3,
    "pixelArtSprites": true,
    "pixelatedLearningText": false
  },
  "gameplay": {
    "captureDwellMs": 200,
    "maxShields": 3,
    "maxQuestionDamage": 1,
    "combatDamageCooldownMs": 1500,
    "offerSupportAfterMs": 8000,
    "combatBurstMs": 3000,
    "autoFire": true,
    "missionRestartOnZeroHealth": false,
    "unresolvedAnswerPodsWeaponImmune": true,
    "magnetAffectsAnswers": false,
    "powerMeterMax": 3,
    "powerPerCompletedPracticeCycle": 1,
    "powerUseCost": 3,
    "powerDuringQuestion": "queue_for_next_burst",
    "retainPermanentRewardsAfterMistakeOrQuit": true
  },
  "scheduling": {
    "recentDaysExclusive": 7,
    "intermediateDaysExclusive": 21,
    "recencyWeights": [
      6,
      3,
      1
    ],
    "priorityWeights": {
      "rare": 0.35,
      "normal": 1.0,
      "focus": 3.0,
      "paused": 0.0
    },
    "needWeights": {
      "recentWrong": 2.0,
      "sparseEvidence": 1.5,
      "reviewNotDue": 0.5,
      "default": 1.0
    },
    "dueReviewMultiplier": 2.0,
    "reserveOlderEveryNWordTargets": 5,
    "olderMinimumAgeDays": 7,
    "distinctTargetCooldown": 2,
    "readyForReview": {
      "minimumCorrect": 5,
      "lastNFirstChoices": 6,
      "minimumMissions": 3,
      "minimumLocalDays": 2
    },
    "reviewIntervalsDays": [
      1,
      3,
      7,
      14
    ]
  },
  "progression": {
    "starsPerPlayerCompletedPrompt": 1,
    "starsForPassiveTimeOrCombat": 0,
    "spendableCurrency": false,
    "unlockThresholds": [
      0,
      5,
      12,
      20,
      30,
      45,
      60,
      75,
      100
    ]
  },
  "audio": {
    "preferredLocale": "en-US",
    "preferApprovedRecordings": true,
    "allowGenericTtsForPhonemes": false,
    "remoteTtsRequiresParentConsent": true,
    "replayCountsAsAnswerRevealingHelp": false,
    "narrationOverlapAllowed": false
  },
  "save": {
    "backend": "indexeddb",
    "cloudSync": false,
    "contentExportFormat": "json",
    "fullBackupFormat": "zip",
    "fullRestoreDefault": "replace_after_parent_confirmation"
  }
}
