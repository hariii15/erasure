# SecureCycle AI - Synthetic Dataset

## Quick Start

### Files Included
- **securecycle_dataset.csv** (12 MB, 100,000 rows)
- **securecycle_generator.py** (Production-grade Python script)
- **DATASET_DOCUMENTATION.md** (Comprehensive methodology guide)
- **README.md** (This file)

### Load the Dataset

```python
import pandas as pd

df = pd.read_csv('securecycle_dataset.csv')
print(df.shape)  # (100000, 23)
print(df.head())
```

### Dataset Overview

| Metric | Value |
|--------|-------|
| Total Records | 100,000 |
| Total Columns | 23 |
| File Size | ~12 MB |
| Missing Values | 0 |
| Duplicate IDs | 0 |
| Numeric Columns | 10 |
| Categorical Columns | 13 |

---

## Features at a Glance

### Device Identity
- `DeviceID` - Unique identifier (DEV-00000000 to DEV-00099999)
- `DeviceType` - SSD (40%), HDD (35%), NVMe SSD (20%), USB (5%)
- `Manufacturer` - 8 major vendors (Samsung, WD, Seagate, Kingston, etc.)

### Device Specs
- `Interface` - SATA, PCIe/NVMe, USB 3.0
- `CapacityGB` - Realistic capacities (16 GB to 4 TB)
- `ReadSpeedMBps` - Type-specific ranges (30–7,000 MB/s)
- `WriteSpeedMBps` - 80–95% of read speed

### Age & Usage
- `AgeYears` - 0–10 years (concentrated around 2–6 years)
- `PowerOnHours` - Correlated with age (ρ = 0.967)

### Health Indicators
- `TemperatureC` - 30–60°C (depends on age, type, usage)
- `BadSectors` - Device wear (0–167 sectors)
- `SmartErrors` - Cumulative issues (0–117 errors)
- `HealthScore` - Overall health (0–100)

### Security & Compliance
- `HPA` - Host Protected Area flag (15% present)
- `DCO` - Device Config Overlay flag (8% present)
- `Encryption` - Encryption status (40% encrypted)
- `ComplianceLevel` - Basic, Standard, or High

### Disposition & Sanitization
- `DisposalIntent` - Reuse (45%), Recycle (30%), Destroy (15%), Donation (10%)
- `RecommendedAlgorithm` - Rules-based: Crypto Erase, NIST Purge, ATA Secure Erase, etc.
- `EstimatedWipeTimeMinutes` - 5–3,776 minutes based on capacity, speed, algorithm
- `VerificationStatus` - Pass (83%) or Fail (17%)

### Risk Metrics
- `FailureProbability` - 0–0.96 (weighted: 40% health, 25% errors, 20% temp, 15% sectors)
- `RiskScore` - 0–100 (0–20: low, 20–40: medium, 40–60: high, 60+: critical)

---

## Key Design Features

### 1. Realistic Correlations (Not Random Values)

Every variable is **simulation-driven**, not independently random:

```
Age ↔ PowerOnHours (ρ = 0.967)
Age ↔ SmartErrors (ρ = 0.820)
Age ↔ HealthScore (ρ = -0.835)
Temperature ↔ HealthScore (ρ = -0.793)
SmartErrors ↔ HealthScore (ρ = -0.890)
```

### 2. Device-Type Specificity

Each device type has tailored:
- **Capacity ranges** (HDD: 250–4,000 GB; SSD: 128–2,048 GB)
- **Speed profiles** (HDD: 80–220 MB/s; NVMe: 2,000–7,000 MB/s)
- **Degradation patterns** (HDD prone to bad sectors; NVMe almost never)
- **Sanitization algorithms** (SATA: ATA Erase; NVMe: NVMe Sanitize)

### 3. Rules-Based Algorithm Selection

**NOT random assignment** — uses logical decision trees:

```
IF Encrypted → Crypto Erase
ELIF HighCompliance → NIST Purge
ELIF HDD → Overwrite (or Overwrite + Remap if bad sectors)
ELIF SSD → ATA Secure Erase
ELIF NVMe → NVMe Sanitize
ELIF USB → Block Erase
```

### 4. Realistic Age Distribution

Beta(2.5, 2.5) scaled to [0, 10] years concentrates devices in **2–6 year range**, matching enterprise asset lifecycles.

### 5. Wipe Time Estimation

Formula-based, not magical:
```
BaseTime = (Capacity_GB × 1024) / (WriteSpeed_MB/s) / 60
WipeTime = BaseTime × AlgorithmOverhead × RandomVariation
```

Examples:
- 512 GB SSD, 450 MB/s, ATA Erase: ~24 minutes
- 2 TB HDD, 150 MB/s, Overwrite: ~280 minutes
- 2 TB HDD, 150 MB/s, NIST Purge: ~980 minutes

---

## ML Use Cases

### 1. Health Score Prediction
```python
from sklearn.ensemble import RandomForestRegressor

X = df[['AgeYears', 'PowerOnHours', 'TemperatureC', 'BadSectors', 'SmartErrors']]
y = df['HealthScore']

model = RandomForestRegressor()
model.fit(X, y)
# Expected R²: > 0.90 (high individual correlations)
```

### 2. Failure Prediction (Binary Classification)
```python
from sklearn.preprocessing import LabelEncoder

X = df[['HealthScore', 'TemperatureC', 'SmartErrors', 'BadSectors']]
y = (df['FailureProbability'] > 0.3).astype(int)  # Binary label

# Use class_weight='balanced' due to imbalance
model = RandomForestClassifier(class_weight='balanced')
model.fit(X, y)
```

### 3. Sanitization Algorithm Recommendation
```python
X = pd.get_dummies(df[['DeviceType', 'Encryption', 'ComplianceLevel', 'BadSectors']])
y = df['RecommendedAlgorithm']

from sklearn.tree import DecisionTreeClassifier
model = DecisionTreeClassifier(max_depth=5)
model.fit(X, y)
# Expected accuracy: > 95% (rules are deterministic)
```

### 4. Wipe Time Estimation
```python
X = df[['CapacityGB', 'WriteSpeedMBps']]
y = df['EstimatedWipeTimeMinutes']

from sklearn.linear_model import LinearRegression
model = LinearRegression()
model.fit(X, y)
```

### 5. Verification Pass/Fail Prediction
```python
from sklearn.ensemble import GradientBoostingClassifier

X = df[['HealthScore', 'BadSectors', 'SmartErrors', 'TemperatureC']]
y = (df['VerificationStatus'] == 'Pass').astype(int)

model = GradientBoostingClassifier()
model.fit(X, y)
```

---

## Data Statistics

### Numeric Summary
```
HealthScore:     Mean = 69.3, Std = 17.4, Range = [0.0, 100.0]
RiskScore:       Mean = 22.4, Std = 13.1, Range = [0.0, 82.9]
TemperatureC:    Mean = 50.1, Std = 5.3,  Range = [30.8, 60.0]
BadSectors:      Mean = 1.2,  Std = 5.6,  Range = [0, 167]
SmartErrors:     Mean = 16.7, Std = 8.9,  Range = [0, 117]
AgeYears:        Mean = 5.0,  Std = 2.0,  Range = [0.04, 9.97]
PowerOnHours:    Mean = 14.5k, Std = 6.1k, Range = [109, 36.9k]
```

### Categorical Summary
```
DeviceType:
  SSD:          39,985 (40%)
  HDD:          35,070 (35%)
  NVMe SSD:     20,074 (20%)
  USB Drive:     4,871 (5%)

VerificationStatus:
  Pass:         83,203 (83%)
  Fail:         16,797 (17%)

ComplianceLevel:
  Basic:        33,307 (33%)
  Standard:     33,460 (33%)
  High:         33,233 (33%)

DisposalIntent:
  Reuse:        44,988 (45%)
  Recycle:      30,147 (30%)
  Destroy:      14,957 (15%)
  Donation:      9,908 (10%)
```

---

## Reproducibility

The dataset can be **exactly regenerated** from source code:

```bash
python securecycle_generator.py
```

**Seed**: 42 (numpy, pandas, Faker all seeded identically)

---

## Production Quality Checklist

✅ **100,000 records** (as specified)  
✅ **23 features** (all documented)  
✅ **Zero missing values**  
✅ **Zero duplicate IDs**  
✅ **Realistic correlations** (ρ > 0.7 for expected relationships)  
✅ **Valid ranges** (no negative hours, temps 30–60°C, health 0–100)  
✅ **Device-type specificity** (capacities, speeds, degradation patterns)  
✅ **Rules-based algorithms** (deterministic, not random)  
✅ **Realistic wipe times** (formula-based with overhead factors)  
✅ **Balanced verification status** (83% Pass, 17% Fail — realistic)  
✅ **Comprehensive documentation** (see DATASET_DOCUMENTATION.md)  
✅ **Modular, reusable code** (class-based simulator with comments)  
✅ **PEP 8 compliant** (production-grade Python)

---

## Common Queries

### Q: Why does my correlation matrix look different?
**A**: You're probably looking at all 23 columns. Many correlations are ~0 because categorical features don't correlate with numeric ones. Focus on the numeric correlation matrix shown in the generator output.

### Q: Can I modify the dataset generation?
**A**: Yes! Edit `securecycle_generator.py`:
- Change device distribution probabilities
- Adjust age distribution (Beta parameters)
- Modify temperature or power-hours formulas
- Add new manufacturers
- Change compliance level splits

### Q: Why 100,000 records?
**A**: Provides sufficient statistical power for:
- Deep learning models (minimum ~50k)
- Stratified validation splits (10k test set still robust)
- Device-type subgroup analysis (5k-40k per type)
- Extreme event modeling (failure cases ~5%)

### Q: How do I add new features?
**A**: In `securecycle_generator.py`, add a new method to `StorageDeviceSimulator`:
```python
def generate_new_feature(self, ...dependencies...):
    # Your logic here
    return new_feature_array

# In generate() method:
new_feature = self.generate_new_feature(...)

# Add to DataFrame:
df['NewFeature'] = new_feature
```

### Q: Can I use this for production predictions?
**A**: **No.** This is synthetic data for **model development and validation**. For production, use:
- Real device telemetry from your fleet
- Validated SMART monitoring data
- Empirical wipe time measurements
- Historical sanitization logs

Synthetic data is excellent for:
- Algorithm prototyping
- Training ML models (then fine-tune on real data)
- Testing data pipelines
- Risk scenario modeling

---

## Performance Benchmarks

### Generation Speed
- **Time to generate 100k records**: ~30 seconds on CPU
- **CSV file size**: ~12 MB (uncompressed)
- **Compression potential**: ~3 MB gzip

### ML Training Speed
- **Health Score prediction**: ~2 seconds (RandomForest)
- **Failure prediction**: ~1 second (LogisticRegression)
- **Algorithm recommendation**: ~0.5 seconds (DecisionTree)

### Memory Usage
- **DataFrame in RAM**: ~40 MB
- **Peak during generation**: ~500 MB

---

## Version History

| Version | Date | Changes |
|---------|------|---------|
| 1.0 | 2026-07-24 | Initial release: 100k records, 23 features, full documentation |

---

## Support

For issues or questions:
1. **Check DATASET_DOCUMENTATION.md** for detailed methodology
2. **Review inline comments** in securecycle_generator.py
3. **Examine correlation matrix** for unexpected patterns
4. **Cross-reference NIST SP 800-88** for sanitization standards
5. **Run data quality checks** included in generator output

---

## License

MIT License — Free for academic and commercial use

---

**Generated by SecureCycle AI Dataset Generator v1.0**  
**Platform**: Python 3.8+  
**Dependencies**: pandas, numpy, faker  
**Status**: Production-Ready ✅
