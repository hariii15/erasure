"""
SecureCycle AI - Synthetic Dataset Generator
============================================

Generates a high-quality synthetic dataset of 100,000 storage devices
for machine learning model training in IT asset sanitization.

This script uses a simulation engine that models realistic relationships
between storage device attributes, not independent random values.

Author: SecureCycle AI
License: MIT
"""

import pandas as pd
import numpy as np
from faker import Faker
import warnings

warnings.filterwarnings('ignore')

# Set seed for reproducibility
RANDOM_SEED = 42
np.random.seed(RANDOM_SEED)
Faker.seed(RANDOM_SEED)


class StorageDeviceSimulator:
    """
    Simulation engine for generating realistic storage device data.
    Models correlations between device age, power hours, temperature,
    health degradation, and failure probability.
    """
    
    # Device type distribution (must sum to 1.0)
    DEVICE_DISTRIBUTION = {
        'SSD': 0.40,
        'HDD': 0.35,
        'NVMe SSD': 0.20,
        'USB Drive': 0.05
    }
    
    # Valid manufacturers
    MANUFACTURERS = ['Samsung', 'Western Digital', 'Seagate', 'Kingston',
                     'Crucial', 'Intel', 'Toshiba', 'SanDisk']
    
    # Device specifications
    DEVICE_SPECS = {
        'HDD': {
            'interface': 'SATA',
            'capacities': [250, 500, 1000, 2000, 4000],
            'read_speed_range': (80, 220),
            'write_speed_factor': (0.85, 0.95)
        },
        'SSD': {
            'interface': 'SATA',
            'capacities': [128, 256, 512, 1024, 2048],
            'read_speed_range': (450, 560),
            'write_speed_factor': (0.80, 0.95)
        },
        'NVMe SSD': {
            'interface': 'PCIe/NVMe',
            'capacities': [256, 512, 1024, 2048],
            'read_speed_range': (2000, 7000),
            'write_speed_factor': (0.85, 0.95)
        },
        'USB Drive': {
            'interface': 'USB 3.0',
            'capacities': [16, 32, 64, 128, 256],
            'read_speed_range': (30, 250),
            'write_speed_factor': (0.70, 0.90)
        }
    }
    
    # Compliance levels
    COMPLIANCE_LEVELS = ['Basic', 'Standard', 'High']
    
    # Disposal intents with realistic probabilities
    DISPOSAL_INTENT_PROBS = {
        'Reuse': 0.45,
        'Recycle': 0.30,
        'Destroy': 0.15,
        'Donation': 0.10
    }
    
    def __init__(self, num_records=100000):
        """Initialize simulator with number of records to generate."""
        self.num_records = num_records
        self.data = {}
    
    def generate_device_types(self):
        """Generate device types with realistic distribution."""
        device_types = np.random.choice(
            list(self.DEVICE_DISTRIBUTION.keys()),
            size=self.num_records,
            p=list(self.DEVICE_DISTRIBUTION.values())
        )
        return device_types
    
    def generate_device_ids(self):
        """Generate unique device identifiers."""
        return [f"DEV-{i:08d}" for i in range(self.num_records)]
    
    def generate_manufacturers(self):
        """Randomly assign manufacturers."""
        return np.random.choice(self.MANUFACTURERS, size=self.num_records)
    
    def generate_age_years(self):
        """
        Generate device age with realistic distribution.
        Most devices are 2-6 years old (beta distribution centered there).
        Range: 0-10 years.
        """
        # Use beta distribution scaled to 0-10 range
        # Beta with alpha=2.5, beta=2.5 is concentrated near middle
        age = np.random.beta(2.5, 2.5, self.num_records) * 10
        return age.round(2)
    
    def generate_power_on_hours(self, age_years):
        """
        Calculate power-on hours based on device age.
        Formula: Age × 2900 + Gaussian noise
        Assumes ~8 hours/day active usage on average.
        """
        base_hours = age_years * 2900
        # Add realistic Gaussian noise (±10% variation)
        noise = np.random.normal(0, base_hours * 0.10)
        poh = base_hours + noise
        # Never negative
        return np.maximum(poh, 0).round(0).astype(int)
    
    def generate_capacity_and_speeds(self, device_types):
        """
        Generate capacity and speeds based on device type.
        Returns: capacities, read speeds, write speeds, interfaces.
        """
        specs = self.DEVICE_SPECS
        capacities = np.zeros(self.num_records)
        read_speeds = np.zeros(self.num_records)
        write_speeds = np.zeros(self.num_records)
        interfaces = np.empty(self.num_records, dtype=object)
        
        for device_type in self.DEVICE_DISTRIBUTION.keys():
            mask = device_types == device_type
            spec = specs[device_type]
            
            # Random capacity from valid options
            capacities[mask] = np.random.choice(
                spec['capacities'],
                size=mask.sum()
            )
            
            # Read speed based on device type
            read_speeds[mask] = np.random.uniform(
                spec['read_speed_range'][0],
                spec['read_speed_range'][1],
                size=mask.sum()
            )
            
            # Write speed is typically 5-20% lower than read speed
            factor = np.random.uniform(
                spec['write_speed_factor'][0],
                spec['write_speed_factor'][1],
                size=mask.sum()
            )
            write_speeds[mask] = (read_speeds[mask] * factor).round(0)
            
            # Interface
            interfaces[mask] = spec['interface']
        
        return capacities.astype(int), read_speeds.round(0).astype(int), \
               write_speeds.astype(int), interfaces
    
    def generate_temperature(self, age_years, device_types, power_on_hours):
        """
        Generate operating temperature based on:
        - Device type (HDDs run hotter)
        - Device age (older = hotter)
        - Power-on hours (more usage = hotter)
        Range: 25-60°C
        """
        base_temp = np.full(self.num_records, 35.0)  # Base ambient + modest load
        
        # Age effect: older devices accumulate dust, run hotter
        age_effect = (age_years / 10) * 15  # 0-15°C increase over 10 years
        
        # Device type effect
        device_effect = np.zeros(self.num_records)
        device_effect[device_types == 'HDD'] = 10  # HDDs run 10°C hotter
        device_effect[device_types == 'SSD'] = 3
        device_effect[device_types == 'NVMe SSD'] = 5
        device_effect[device_types == 'USB Drive'] = 1
        
        # Power usage effect: normalized to 0-5°C range
        power_normalized = (power_on_hours / power_on_hours.max()) * 5
        
        # Combine with Gaussian noise
        temperature = base_temp + age_effect + device_effect + power_normalized
        noise = np.random.normal(0, 2, self.num_records)
        temperature = temperature + noise
        
        # Clamp to realistic range
        return np.clip(temperature, 25, 60).round(1)
    
    def generate_bad_sectors(self, age_years, device_types):
        """
        Generate bad sectors based on device type and age.
        - New devices: mostly 0
        - Old HDDs: can have 20+
        - NVMe: almost always 0
        - SSDs: rare but possible
        """
        bad_sectors = np.zeros(self.num_records, dtype=int)
        
        for i, (device_type, age) in enumerate(zip(device_types, age_years)):
            if device_type == 'HDD':
                # HDD degradation model: exponential probability with age
                # P(bad_sectors > 0) increases with age
                if age < 2:
                    prob_has_bad = 0.05
                elif age < 5:
                    prob_has_bad = 0.15
                elif age < 8:
                    prob_has_bad = 0.40
                else:
                    prob_has_bad = 0.65
                
                if np.random.random() < prob_has_bad:
                    # Exponential distribution centered around device age
                    bad_sectors[i] = int(np.random.exponential(age * 2))
                    
            elif device_type == 'SSD':
                # SSDs rarely have bad sectors in traditional sense
                if age > 8 and np.random.random() < 0.05:
                    bad_sectors[i] = np.random.randint(1, 5)
                    
            elif device_type == 'NVMe SSD':
                # NVMe almost never reports bad sectors
                if np.random.random() < 0.01:
                    bad_sectors[i] = 1
        
        return bad_sectors
    
    def generate_smart_errors(self, age_years, bad_sectors, temperature):
        """
        Generate SMART errors based on:
        - Age: older devices more likely to have errors
        - Bad sectors: correlated with SMART errors
        - Temperature: higher temp = more errors
        """
        smart_errors = np.zeros(self.num_records, dtype=int)
        
        # Age factor (0-30 errors over 10 years)
        age_factor = (age_years / 10) * 30
        
        # Bad sector factor (each bad sector implies ~0.5 SMART errors)
        sector_factor = bad_sectors * 0.5
        
        # Temperature factor (each °C above 45 adds ~0.2 errors)
        temp_factor = np.maximum(temperature - 45, 0) * 0.2
        
        # Combine with Poisson noise (realistic for error counts)
        base_errors = age_factor + sector_factor + temp_factor
        smart_errors = np.random.poisson(base_errors).astype(int)
        
        return smart_errors
    
    def generate_health_score(self, age_years, bad_sectors, 
                             temperature, smart_errors, device_types):
        """
        Calculate device health score using realistic formula.
        Health = 100 - age_penalty - bad_sector_penalty 
                     - temperature_penalty - smart_error_penalty + noise
        Range: 0-100
        """
        # Base health
        health = np.full(self.num_records, 100.0)
        
        # Age penalty: linear degradation (max 40 points over 10 years)
        health -= (age_years / 10) * 40
        
        # Bad sector penalty (each bad sector = -2 health)
        health -= np.minimum(bad_sectors * 2, 30)  # Cap at -30
        
        # Temperature penalty
        # Each degree above 45°C = -0.5 health
        health -= np.maximum(temperature - 45, 0) * 0.5
        
        # SMART error penalty (each error = -0.5 health)
        health -= np.minimum(smart_errors * 0.5, 25)  # Cap at -25
        
        # Device type adjustments (NVMe generally healthier than HDD)
        device_boost = np.zeros(self.num_records)
        device_boost[device_types == 'NVMe SSD'] = 5
        device_boost[device_types == 'SSD'] = 3
        health += device_boost
        
        # Add small random noise for variation
        noise = np.random.normal(0, 3, self.num_records)
        health += noise
        
        # Clamp to 0-100 range
        return np.clip(health, 0, 100).round(1)
    
    def generate_binary_feature(self, probability, size=None):
        """Helper to generate binary features with given probability."""
        if size is None:
            size = self.num_records
        return (np.random.random(size) < probability).astype(int)
    
    def generate_hpa_dco(self):
        """
        Generate HPA (Host Protected Area) and DCO (Device Configuration Overlay) flags.
        HPA: 15% probability
        DCO: 8% probability
        """
        hpa = self.generate_binary_feature(0.15)
        dco = self.generate_binary_feature(0.08)
        return hpa, dco
    
    def generate_encryption(self):
        """Generate encryption status: 40% probability."""
        return self.generate_binary_feature(0.40)
    
    def generate_compliance_level(self):
        """Randomly assign compliance level."""
        return np.random.choice(self.COMPLIANCE_LEVELS, size=self.num_records)
    
    def generate_disposal_intent(self):
        """Assign disposal intent based on realistic probabilities."""
        return np.random.choice(
            list(self.DISPOSAL_INTENT_PROBS.keys()),
            size=self.num_records,
            p=list(self.DISPOSAL_INTENT_PROBS.values())
        )
    
    def generate_recommended_algorithm(self, device_types, encryption, 
                                       compliance_level, bad_sectors):
        """
        Generate recommended sanitization algorithm based on device type,
        encryption status, and compliance requirements.
        NOT random assignment - uses logical rules.
        """
        algorithm = np.empty(self.num_records, dtype=object)
        
        for i in range(self.num_records):
            device_type = device_types[i]
            is_encrypted = encryption[i] == 1
            compliance = compliance_level[i]
            has_bad_sectors = bad_sectors[i] > 0
            
            # Decision tree for algorithm selection
            if is_encrypted:
                # Encrypted devices use crypto erase when possible
                algorithm[i] = 'Crypto Erase'
            elif compliance == 'High':
                # High compliance requires NIST-grade sanitization
                algorithm[i] = 'NIST Purge'
            elif device_type == 'HDD':
                # HDDs use overwrite methods
                if has_bad_sectors:
                    algorithm[i] = 'Overwrite + Bad Sector Remap'
                else:
                    algorithm[i] = 'Overwrite'
            elif device_type == 'SSD':
                # SSDs use ATA Secure Erase
                algorithm[i] = 'ATA Secure Erase'
            elif device_type == 'NVMe SSD':
                # NVMe uses native sanitize command
                algorithm[i] = 'NVMe Sanitize'
            elif device_type == 'USB Drive':
                # USB drives use block erase
                algorithm[i] = 'Block Erase'
            else:
                algorithm[i] = 'Standard Erase'
        
        return algorithm
    
    def estimate_wipe_time(self, device_types, capacities, write_speeds, 
                           algorithm):
        """
        Estimate sanitization wipe time (minutes) based on:
        - Device capacity
        - Write speed
        - Sanitization algorithm
        - Overhead for verification
        """
        wipe_time = np.zeros(self.num_records)
        
        for i in range(self.num_records):
            capacity = capacities[i]
            write_speed = write_speeds[i]
            device_type = device_types[i]
            algo = algorithm[i]
            
            # Base write time: capacity (GB) / write speed (MB/s) in minutes
            # Convert: (GB * 1024 MB/GB) / (MB/s) / 60 s/min
            if write_speed > 0:
                base_time = (capacity * 1024) / write_speed / 60
            else:
                base_time = 60  # Fallback for slow devices
            
            # Algorithm overhead factors
            overhead = 1.0
            if algo == 'NIST Purge':
                overhead = 3.5  # Multiple passes required
            elif algo == 'Overwrite + Bad Sector Remap':
                overhead = 2.2
            elif algo == 'NVMe Sanitize':
                overhead = 0.8  # Fast native command
            elif algo == 'ATA Secure Erase':
                overhead = 1.2
            elif algo == 'Block Erase':
                overhead = 0.6  # USB drives typically fast
            elif algo == 'Overwrite':
                overhead = 1.0
            else:
                overhead = 1.5
            
            wipe_time[i] = base_time * overhead
            
            # Add random variation (±15%)
            variation = np.random.uniform(0.85, 1.15)
            wipe_time[i] *= variation
        
        return np.maximum(wipe_time, 5).round(1)  # Min 5 minutes
    
    def generate_verification_status(self, health_score, bad_sectors, 
                                    smart_errors):
        """
        Generate verification status (Pass/Fail) based on device health.
        Higher health, fewer bad sectors, fewer SMART errors = more likely to pass.
        """
        # Calculate pass probability with vectorized operations
        health_factor = health_score / 100  # 0-1
        bad_sector_factor = np.maximum(0, 1 - (bad_sectors / 50))  # Cap at 50 sectors
        smart_factor = np.maximum(0, 1 - (smart_errors / 100))  # Cap at 100 errors
        
        pass_probability = (health_factor + bad_sector_factor + smart_factor) / 3
        pass_probability = np.clip(pass_probability, 0.1, 0.95)
        
        status = np.where(
            np.random.random(self.num_records) < pass_probability,
            'Pass', 'Fail'
        )
        return status
    
    def generate_failure_probability(self, health_score, temperature, 
                                    smart_errors, bad_sectors):
        """
        Generate failure probability as derived feature for ML training.
        Failure more likely with: low health, high temp, many SMART errors, bad sectors.
        """
        # Normalized factors (0-1 range)
        health_risk = (100 - health_score) / 100
        temp_risk = np.maximum(temperature - 50, 0) / 10  # Risk above 50°C
        error_risk = np.minimum(smart_errors / 100, 1.0)
        sector_risk = np.minimum(bad_sectors / 50, 1.0)
        
        # Combined risk with weighted importance
        failure_prob = (
            health_risk * 0.40 +
            temp_risk * 0.20 +
            error_risk * 0.25 +
            sector_risk * 0.15
        )
        
        return np.clip(failure_prob, 0, 1).round(3)
    
    def generate_risk_score(self, health_score, smart_errors, 
                           temperature, failure_prob):
        """
        Generate overall risk score (0-100) based on multiple factors.
        """
        risk = np.zeros(self.num_records)
        
        # Health component (40% weight)
        risk += (100 - health_score) * 0.40
        
        # SMART error component (25% weight)
        risk += np.minimum(smart_errors * 0.25, 25)
        
        # Temperature component (20% weight)
        risk += np.maximum(temperature - 45, 0) * 0.5
        
        # Failure probability component (15% weight)
        risk += failure_prob * 15
        
        return np.clip(risk, 0, 100).round(1)
    
    def generate(self):
        """Main generation pipeline."""
        print("Generating device types...")
        device_types = self.generate_device_types()
        
        print("Generating device IDs...")
        device_ids = self.generate_device_ids()
        
        print("Generating manufacturers...")
        manufacturers = self.generate_manufacturers()
        
        print("Generating device age...")
        age_years = self.generate_age_years()
        
        print("Generating power-on hours...")
        power_on_hours = self.generate_power_on_hours(age_years)
        
        print("Generating capacity and speeds...")
        capacities, read_speeds, write_speeds, interfaces = \
            self.generate_capacity_and_speeds(device_types)
        
        print("Generating temperature...")
        temperature = self.generate_temperature(age_years, device_types, 
                                               power_on_hours)
        
        print("Generating bad sectors...")
        bad_sectors = self.generate_bad_sectors(age_years, device_types)
        
        print("Generating SMART errors...")
        smart_errors = self.generate_smart_errors(age_years, bad_sectors, 
                                                  temperature)
        
        print("Calculating health score...")
        health_score = self.generate_health_score(age_years, bad_sectors, 
                                                 temperature, smart_errors, 
                                                 device_types)
        
        print("Generating HPA and DCO...")
        hpa, dco = self.generate_hpa_dco()
        
        print("Generating encryption status...")
        encryption = self.generate_encryption()
        
        print("Generating compliance level...")
        compliance_level = self.generate_compliance_level()
        
        print("Generating disposal intent...")
        disposal_intent = self.generate_disposal_intent()
        
        print("Generating recommended algorithm...")
        algorithm = self.generate_recommended_algorithm(
            device_types, encryption, compliance_level, bad_sectors
        )
        
        print("Estimating wipe time...")
        wipe_time = self.estimate_wipe_time(device_types, capacities, 
                                           write_speeds, algorithm)
        
        print("Generating verification status...")
        verification_status = self.generate_verification_status(
            health_score, bad_sectors, smart_errors
        )
        
        print("Calculating failure probability...")
        failure_prob = self.generate_failure_probability(
            health_score, temperature, smart_errors, bad_sectors
        )
        
        print("Calculating risk score...")
        risk_score = self.generate_risk_score(health_score, smart_errors, 
                                             temperature, failure_prob)
        
        # Compile into DataFrame
        df = pd.DataFrame({
            'DeviceID': device_ids,
            'DeviceType': device_types,
            'Manufacturer': manufacturers,
            'Interface': interfaces,
            'CapacityGB': capacities,
            'AgeYears': age_years,
            'PowerOnHours': power_on_hours,
            'ReadSpeedMBps': read_speeds,
            'WriteSpeedMBps': write_speeds,
            'TemperatureC': temperature,
            'BadSectors': bad_sectors,
            'SmartErrors': smart_errors,
            'HealthScore': health_score,
            'HPA': hpa,
            'DCO': dco,
            'Encryption': encryption,
            'ComplianceLevel': compliance_level,
            'DisposalIntent': disposal_intent,
            'RecommendedAlgorithm': algorithm,
            'EstimatedWipeTimeMinutes': wipe_time,
            'VerificationStatus': verification_status,
            'FailureProbability': failure_prob,
            'RiskScore': risk_score
        })
        
        return df


def main():
    """Main execution function."""
    print("=" * 70)
    print("SecureCycle AI - Synthetic Dataset Generator")
    print("=" * 70)
    print()
    
    # Generate dataset
    print(f"Generating dataset with 100,000 records...")
    print()
    
    simulator = StorageDeviceSimulator(num_records=100000)
    df = simulator.generate()
    
    # Save to CSV
    output_path = '/mnt/user-data/outputs/securecycle_dataset.csv'
    print(f"\nSaving to {output_path}...")
    df.to_csv(output_path, index=False)
    print(f"✓ Dataset saved successfully")
    
    # Print summary statistics
    print("\n" + "=" * 70)
    print("SUMMARY STATISTICS")
    print("=" * 70)
    print(df.describe().to_string())
    
    # Print value counts for categorical columns
    print("\n" + "=" * 70)
    print("CATEGORICAL DISTRIBUTIONS")
    print("=" * 70)
    
    categorical_cols = ['DeviceType', 'Manufacturer', 'Interface', 
                       'ComplianceLevel', 'DisposalIntent', 
                       'RecommendedAlgorithm', 'VerificationStatus']
    
    for col in categorical_cols:
        print(f"\n{col}:")
        print(df[col].value_counts().to_string())
    
    # Print correlation matrix for numeric columns
    print("\n" + "=" * 70)
    print("CORRELATION MATRIX (Numeric Columns)")
    print("=" * 70)
    numeric_cols = ['AgeYears', 'PowerOnHours', 'TemperatureC', 'BadSectors',
                   'SmartErrors', 'HealthScore', 'RiskScore', 'FailureProbability',
                   'EstimatedWipeTimeMinutes', 'ReadSpeedMBps', 'WriteSpeedMBps']
    
    correlation_matrix = df[numeric_cols].corr()
    print(correlation_matrix.to_string())
    
    # Sample rows
    print("\n" + "=" * 70)
    print("SAMPLE RECORDS (First 10 rows)")
    print("=" * 70)
    print(df.head(10).to_string())
    
    # Data quality checks
    print("\n" + "=" * 70)
    print("DATA QUALITY CHECKS")
    print("=" * 70)
    print(f"Total records: {len(df)}")
    print(f"Missing values: {df.isnull().sum().sum()}")
    print(f"Duplicate DeviceIDs: {df['DeviceID'].duplicated().sum()}")
    print(f"HealthScore range: {df['HealthScore'].min():.1f} - {df['HealthScore'].max():.1f}")
    print(f"RiskScore range: {df['RiskScore'].min():.1f} - {df['RiskScore'].max():.1f}")
    print(f"TemperatureC range: {df['TemperatureC'].min():.1f} - {df['TemperatureC'].max():.1f}")
    
    # Verify realistic relationships
    print("\nKey Correlations:")
    print(f"  Age vs HealthScore: {df['AgeYears'].corr(df['HealthScore']):.3f} (negative = expected)")
    print(f"  Age vs SmartErrors: {df['AgeYears'].corr(df['SmartErrors']):.3f} (positive = expected)")
    print(f"  Temperature vs HealthScore: {df['TemperatureC'].corr(df['HealthScore']):.3f} (negative = expected)")
    print(f"  BadSectors vs RiskScore: {df['BadSectors'].corr(df['RiskScore']):.3f} (positive = expected)")
    
    print("\n" + "=" * 70)
    print("✓ Dataset generation complete!")
    print("=" * 70)
    
    return df


if __name__ == '__main__':
    df = main()
