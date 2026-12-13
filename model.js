window.SpendWiseModel = {
  "method": "k-means",
  "samples": 800,
  "features": [
    "food",
    "transport",
    "education",
    "housing",
    "personal",
    "entertainment",
    "technology",
    "health",
    "other"
  ],
  "distanceLimit": 0.016408918303326414,
  "clusters": [
    {
      "centroid": [
        0.172635238423907,
        0.07777839072787998,
        0.11447833250453678,
        0.29501985777265854,
        0.036470004178643774,
        0.050321870706594225,
        0.11585149409368858,
        0.0697245468259872,
        0.06772026476610395
      ],
      "dominant": [
        "housing",
        "food"
      ]
    },
    {
      "centroid": [
        0.14223113992149228,
        0.06824133184321411,
        0.09903939377762996,
        0.38560968507188853,
        0.03307891197792322,
        0.0497460975768363,
        0.10100520792531574,
        0.06355687000917006,
        0.05749136189652981
      ],
      "dominant": [
        "housing",
        "food"
      ]
    },
    {
      "centroid": [
        0.10845952738483253,
        0.0686147282625777,
        0.07928460766164329,
        0.4627858997883002,
        0.03329487344802368,
        0.04469981598799235,
        0.0867778169879485,
        0.05812387016123919,
        0.057958860317442566
      ],
      "dominant": [
        "housing",
        "food"
      ]
    }
  ],
  "evaluation": {
    "holdout": 200,
    "holdoutClusterSizes": [
      57,
      68,
      75
    ],
    "holdoutSilhouette": 0.161,
    "holdoutMeanSquaredDistance": 0.008337,
    "baselineMeanSquaredDistance": 0.013646
  },
  "retail": [
    {
      "name": "customer_shopping_behavior.csv",
      "rows": 5050,
      "uniqueIds": 5000,
      "missingAmounts": 556
    },
    {
      "name": "shopping_trends.csv",
      "rows": 3900,
      "uniqueIds": 3900,
      "missingAmounts": 0
    }
  ],
  "retailSharedIds": 3900
};
