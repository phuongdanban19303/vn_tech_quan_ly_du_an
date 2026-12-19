import '@testing-library/jest-dom';
import testSeedData from './tests/fixtures/seedData.json';
import { registerTestSeedFixture } from './services/dataStore.js';

registerTestSeedFixture(testSeedData);
