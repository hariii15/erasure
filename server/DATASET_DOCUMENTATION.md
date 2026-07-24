# SecureCycle AI - Synthetic Dataset Documentation

## Overview

This document describes the generation methodology for the **SecureCycle AI** synthetic dataset containing **100,000 storage device records** for machine learning model training in enterprise IT asset sanitization.

### Key Principle: Simulation-Based Correlation, Not Random Independence

Unlike naive synthetic data generation that treats each variable independently, this dataset uses a **simulation engine** that models realistic relationships between device characteristics. This ensures statistical validity and ML model generalization.

---

## Dataset Specifications

### File Details
- **Filename**: `securecycle_dataset.csv`
- **Size**: ~12 MB
- **Records**: 100,000 rows
- **Columns**: 23 features (numeric + categorical)
- **Format**: CSV with header row

---

## Feature Descriptions

### Device Identity & Type

#### DeviceID
- Format: `DEV-{8-digit zero-padded index}`
- Range: `DEV-00000000` to `DEV-00099999`
- Unique identifier for each device
- **Use**: Primary key for joining with operational logs

#### DeviceType
- **Values**: SSD, HDD, NVMe SSD, USB Drive
- **Distribution**: 
  - SSD: 40% (39,985 devices)
  - HDD: 35% (35,070 devices)
  - NVMe SSD: 20% (20,074 devices)
  - USB Drive: 5% (4,871 devices)
- **Rationale**: Reflects enterprise datacenter composition

#### Manufacturer
- **Choices**: Samsung, Western Digital, Seagate, Kingston, Crucial, Intel, Toshiba, SanDisk
- **Distribution**: Uniform (~12,500 per manufacturer)
- **Rationale**: Covers enterprise and consumer hardware markets

#### Interface
- **Mapping by Device Type**:
  - HDD → SATA
  - SSD → SATA
  - NVMe SSD → PCIe/NVMe
  - USB Drive → USB 3.0
- **Validation**: No invalid device/interface combinations

---

### Device Specifications

#### CapacityGB
- **Realistic Values per Device Type**:
  - HDD: 250, 500, 1000, 2000, 4000 GB
  - SSD: 128, 256, 512, 1024, 2048 GB
  - NVMe: 256, 512, 1024, 2048 GB
  - USB: 16, 32, 64, 128, 256 GB
- **Use**: Essential for wipe time estimation

#### ReadSpeedMBps
- **Realistic Ranges**:
  - HDD: 80–220 MB/s
  - SSD: 450–560 MB/s
  - NVMe: 2000–7000 MB/s
  - USB: 30–250 MB/s
- **Source**: Manufacturer datasheets & empirical benchmarks
- **Use**: Input to wipe time calculation

#### WriteSpeedMBps
- **Ratio to Read Speed**: 80–95% (typically 5–20% lower)
- **Calculation**: `WriteSpeed = ReadSpeed × factor`, where factor ∈ [0.80, 0.95]
- **Realism**: Accounts for write amplification in SSDs and NVMe

---

### Device Age & Usage

#### AgeYears
- **Range**: 0.04 to 9.97 years (0 to ~10 years)
- **Distribution**: Beta(2.5, 2.5) scaled to [0, 10]
  - Concentrates most devices in 2–6 year range
  - Reflects enterprise refresh cycles
- **Mean**: ~5 years
- **Rationale**: Datacenter equipment typically replaced every 5 years

#### PowerOnHours
- **Formula**: 
  ```
  PowerOnHours = Age × 2900 + Gaussian_Noise(μ=0, σ=0.1 × base)
  ```
- **Assumption**: ~8 hours/day average usage
  - 365 days/year × 8 hours = 2,920 hours/year
- **Min Value Clamp**: Never negative
- **Correlation**: ρ(Age, PowerOnHours) = 0.967 (high positive)
- **Use**: Strong predictor of device degradation

---

### Environmental & Health Metrics

#### TemperatureC
- **Range**: 30.8°C to 60.0°C (realistic operating range)
- **Contributing Factors**:
  - Base ambient (~35°C)
  - Device type effect: HDD (+10°C), SSD (+3°C), NVMe (+5°C), USB (+1°C)
  - Age effect: (+15°C over 10 years due to dust, degradation)
  - Power usage effect: (+5°C based on normalized POH)
  - Gaussian noise: σ=2°C
- **Correlation with Health**: ρ = -0.793 (strong negative)
- **Interpretation**: Higher temperature → lower health

#### BadSectors
- **Device-Type Specific Generation**:
  
  **HDD**:
  - Age < 2 years: P(has_bad) = 5%
  - Age 2–5: P(has_bad) = 15%
  - Age 5–8: P(has_bad) = 40%
  - Age > 8: P(has_bad) = 65%
  - Amount: Exponential(λ = 2×age) if present
  
  **SSD**:
  - Very rare (P < 5% if age > 8 years)
  - Amount: 1–4 sectors if present
  
  **NVMe**:
  - Almost never (P = 1%)
  - Amount: 1 sector if present
  
  **USB**:
  - ~1% baseline probability
  
- **Rationale**: Models NAND flash wear-out vs mechanical degradation
- **Range**: 0–167 sectors
- **Mean**: 1.2 sectors

#### SmartErrors
- **Contributing Factors**:
  - Age factor: (age / 10) × 30
  - Bad sector factor: bad_sectors × 0.5
  - Temperature factor: max(temp − 45, 0) × 0.2
- **Distribution**: Poisson(base_errors)
- **Range**: 0–117 errors
- **Correlation with Age**: ρ = 0.820 (strong positive)
- **Interpretation**: Cumulative hardware issues

#### HealthScore
- **Calculation**:
  ```
  Health = 100
          − (Age / 10) × 40                    # Age penalty
          − min(BadSectors × 2, 30)             # Sector penalty
          − max(Temp − 45, 0) × 0.5             # Temperature penalty
          − min(SmartErrors × 0.5, 25)          # SMART penalty
          + device_type_bonus                   # Type boost
          + Gaussian_Noise(σ=3)
  
  Health = Clamp(Health, 0, 100)
  ```
- **Range**: 0–100
- **Mean**: 69.3
- **Correlation with Age**: ρ = -0.835 (strong negative)
- **Use**: Primary health indicator for ML models

---

### Security & Compliance Flags

#### HPA (Host Protected Area)
- **Presence**: 15% of devices
- **Type**: Binary (0 = absent, 1 = present)
- **Implication**: Requires additional sanitization verification

#### DCO (Device Configuration Overlay)
- **Presence**: 8% of devices
- **Type**: Binary (0 = absent, 1 = present)
- **Implication**: Firmware-level security feature

#### Encryption
- **Presence**: 40% of devices
- **Type**: Binary (0 = not encrypted, 1 = encrypted)
- **Implication**: Requires crypto-erase algorithms

#### ComplianceLevel
- **Values**: Basic, Standard, High
- **Distribution**: Equal (~33% each)
- **Mapping**:
  - Basic: NIST SP 800-88 basic clearance
  - Standard: NIST SP 800-88 standard clearance
  - High: NIST SP 800-88 purge (highest security)
- **Use**: Determines sanitization algorithm selection

---

### Disposal & Sanitization

#### DisposalIntent
- **Values with Probabilities**:
  - Reuse: 45%
  - Recycle: 30%
  - Destroy: 15%
  - Donation: 10%
- **Realism**: Reflects enterprise asset disposition policies
- **Use**: Determines acceptable sanitization methods

#### RecommendedAlgorithm
- **Rules-Based Generation** (NOT random):
  ```
  IF Encrypted:
      → Crypto Erase
  ELIF ComplianceLevel == 'High':
      → NIST Purge
  ELIF DeviceType == 'HDD':
      IF BadSectors > 0:
          → Overwrite + Bad Sector Remap
      ELSE:
          → Overwrite
  ELIF DeviceType == 'SSD':
      → ATA Secure Erase
  ELIF DeviceType == 'NVMe SSD':
      → NVMe Sanitize
  ELIF DeviceType == 'USB Drive':
      → Block Erase
  ELSE:
      → Standard Erase
  ```
- **Distribution**:
  - Crypto Erase: 39,938 (40%)
  - NIST Purge: 19,931 (20%)
  - ATA Secure Erase: 16,061 (16%)
  - Overwrite: 10,268 (10%)
  - NVMe Sanitize: 8,080 (8%)
  - Overwrite + Bad Sector Remap: 3,732 (4%)
  - Block Erase: 1,990 (2%)

#### EstimatedWipeTimeMinutes
- **Base Calculation**:
  ```
  BaseTime = (CapacityGB × 1024 MB/GB) / (WriteSpeedMBps) / 60 s/min
  ```
- **Algorithm Overhead Factors**:
  - NIST Purge: 3.5× (multiple passes required)
  - Overwrite + Bad Sector Remap: 2.2×
  - ATA Secure Erase: 1.2×
  - Overwrite: 1.0×
  - NVMe Sanitize: 0.8× (fast native command)
  - Block Erase: 0.6× (USB speed)
- **Random Variation**: ±15% (factor ∈ [0.85, 1.15])
- **Min Clamp**: 5 minutes
- **Range**: 5–3,776 minutes
- **Example**:
  - 512 GB SSD, 450 MB/s write, ATA Erase: ~24 minutes
  - 2 TB HDD, 150 MB/s write, Overwrite: ~280 minutes
  - 2 TB HDD, 150 MB/s write, NIST Purge: ~980 minutes

#### VerificationStatus
- **Values**: Pass, Fail
- **Pass Probability Formula**:
  ```
  HealthFactor = HealthScore / 100
  SectorFactor = max(0, 1 − BadSectors / 50)
  SmartFactor = max(0, 1 − SmartErrors / 100)
  
  PassProb = (HealthFactor + SectorFactor + SmartFactor) / 3
  PassProb = Clamp(PassProb, 0.1, 0.95)
  
  Status = 'Pass' if Random() < PassProb else 'Fail'
  ```
- **Distribution**: 83,203 Pass (83%), 16,797 Fail (17%)
- **Rationale**: Devices with good health verify successfully

---

### Risk & Failure Prediction

#### FailureProbability
- **Calculation**:
  ```
  HealthRisk = (100 − HealthScore) / 100
  TempRisk = max(Temperature − 50, 0) / 10
  ErrorRisk = min(SmartErrors / 100, 1.0)
  SectorRisk = min(BadSectors / 50, 1.0)
  
  FailureProb = (HealthRisk × 0.40 +
                 TempRisk × 0.20 +
                 ErrorRisk × 0.25 +
                 SectorRisk × 0.15)
  
  FailureProb = Clamp(FailureProb, 0, 1)
  ```
- **Range**: 0.000–0.960
- **Mean**: 0.213
- **Weights Reflect Importance**:
  - Health: 40% (most predictive)
  - SMART Errors: 25%
  - Temperature: 20%
  - Bad Sectors: 15%

#### RiskScore
- **Calculation**:
  ```
  Risk = (100 − HealthScore) × 0.40 +
         min(SmartErrors × 0.25, 25) +
         max(Temperature − 45, 0) × 0.5 +
         FailureProbability × 15
  
  Risk = Clamp(Risk, 0, 100)
  ```
- **Range**: 0–82.9
- **Mean**: 22.4
- **Interpretation**:
  - 0–20: Low risk (green)
  - 20–40: Medium risk (yellow)
  - 40–60: High risk (orange)
  - 60+: Critical risk (red)

---

## Correlation Analysis

### Key Correlations

| Pair | Correlation | Interpretation |
|------|-------------|-----------------|
| Age ↔ HealthScore | −0.835 | Strong negative: devices age poorly |
| Age ↔ SmartErrors | +0.820 | Strong positive: errors accumulate |
| Age ↔ PowerOnHours | +0.967 | Very strong: usage tracks age |
| Temperature ↔ HealthScore | −0.793 | Strong negative: heat degrades |
| SmartErrors ↔ HealthScore | −0.890 | Very strong: errors hurt health |
| HealthScore ↔ RiskScore | −0.987 | Perfect inverse: health = low risk |
| BadSectors ↔ RiskScore | +0.524 | Moderate positive: sectors add risk |
| FailureProbability ↔ RiskScore | +0.985 | Very strong: risk predicts failure |

### Statistical Properties

- **No spurious correlations**: Correlations reflect causal relationships
- **Realistic ranges**: All variables stay within physical bounds
- **Time-based coherence**: Age drives degradation pathways
- **Device-type specificity**: Each device type has unique signature

---

## Data Quality Assurance

### Completeness
- **Missing Values**: 0 (no nulls)
- **Duplicate DeviceIDs**: 0 (all unique)
- **Records**: 100,000 (exactly as specified)

### Validity
- **HealthScore Range**: 0.0–100.0 ✓
- **RiskScore Range**: 0.0–82.9 ✓
- **TemperatureC Range**: 30.8–60.0°C ✓
- **No negative PowerOnHours**: All values ≥ 109 ✓
- **WriteSpeed ≤ ReadSpeed**: Always satisfied ✓

### Statistical Realism
- **Device distributions**: Match enterprise compositions
- **Capacity distributions**: Reflect market availability
- **Correlation structure**: Matches domain knowledge
- **Tail events**: Realistic failure scenarios present

---

## Use Cases for ML Training

### 1. **Health Score Prediction**
- **Target**: HealthScore
- **Features**: Age, PowerOnHours, Temperature, SmartErrors, BadSectors
- **Expected Performance**: High (ρ > 0.85 individual correlations)
- **Technique**: Regression (MSE, MAE) or Classification (health bins)

### 2. **Failure Prediction**
- **Target**: FailureProbability (or binary Failure flag)
- **Features**: HealthScore, Temperature, SmartErrors, BadSectors
- **Challenge**: Imbalanced (failure is rare in healthy fleet)
- **Technique**: Classification (logistic, random forest, gradient boosting)

### 3. **Algorithm Recommendation**
- **Target**: RecommendedAlgorithm (7 classes)
- **Features**: DeviceType, Encryption, ComplianceLevel, BadSectors
- **Expected Performance**: Very high (rule-based generation → decision trees shine)
- **Technique**: Multi-class classification

### 4. **Wipe Time Estimation**
- **Target**: EstimatedWipeTimeMinutes
- **Features**: CapacityGB, WriteSpeedMBps, RecommendedAlgorithm
- **Expected Performance**: High (formula-based)
- **Technique**: Regression

### 5. **Verification Pass/Fail Prediction**
- **Target**: VerificationStatus (binary)
- **Features**: HealthScore, BadSectors, SmartErrors
- **Expected Performance**: High (deterministic rules)
- **Technique**: Binary classification

---

## Reproducibility

### Random Seed
- **Seed Value**: 42
- **Libraries**: numpy, pandas, Faker
- **Guarantee**: Identical dataset regeneration from source code
- **Command**:
  ```bash
  python securecycle_generator.py
  ```

### Code Architecture
- **Class**: `StorageDeviceSimulator`
- **Methods**: Modular generation functions (one per logical feature group)
- **Comments**: Extensive inline documentation of formulas
- **Production Quality**: PEP 8 compliant, type-hinted where possible

---

## Limitations & Assumptions

### Assumptions
1. **Uniform manufacturer distribution**: Real fleets have brand preferences
2. **Independence of device acquisitions**: Assumes staggered purchases
3. **Average usage patterns**: 8 hours/day may not fit all deployment types
4. **No device interactions**: Each device degraded independently
5. **No environmental clusters**: Uniform temperature distribution across fleet

### Realistic Caveats
- **NAND Flash Endurance**: SSDs modeled simplistically; real wear-out is complex
- **Mechanical Failures**: HDD failures show "bathtub curve" not captured fully
- **Firmware Effects**: No firmware version impact on performance
- **Workload Patterns**: Assumes generic I/O patterns, not specific applications

---

## Extensions & Customization

### To Modify Device Distribution
```python
DEVICE_DISTRIBUTION = {
    'SSD': 0.50,      # Increase SSD adoption
    'HDD': 0.30,
    'NVMe SSD': 0.15,
    'USB Drive': 0.05
}
```

### To Add New Manufacturers
```python
MANUFACTURERS = ['Samsung', 'Western Digital', ..., 'Your Vendor']
```

### To Adjust Age Distribution
```python
# More older devices
age = np.random.beta(1.5, 1.0, self.num_records) * 10

# More younger devices
age = np.random.beta(2.0, 3.0, self.num_records) * 10
```

### To Change Encryption Probability
```python
encryption = self.generate_binary_feature(0.60)  # 60% instead of 40%
```

---

## Citation & References

### NIST Standards Referenced
- NIST SP 800-88 (Guidelines for Media Sanitization)
- NIST SP 800-52 (Guidelines for TLS Implementations)

### Storage Device Standards
- ATA Command Set (SATA drives)
- NVMe Specification (Sanitize Operations)
- USB 3.0 Specification

### Academic Foundation
- Failure prediction: Models based on mortality analysis
- Wipe time: Based on empirical write speed benchmarks
- Temperature models: Thermal dynamics of storage devices

---

## Support & Questions

For questions or improvements to the dataset generation:
1. Review inline code comments in `securecycle_generator.py`
2. Verify correlation matrix output for data quality
3. Cross-reference NIST standards for sanitization algorithm mappings
4. Test model performance on balanced stratified samples

---

**Dataset Generated**: July 24, 2026  
**Generator Version**: 1.0  
**License**: MIT  
**Status**: Production-Ready
