import configureStore, { getStore } from '../store';
describe('store', () => {
  it('getStore returns the configured store', () => {
    const { store } = configureStore();
    expect(getStore()).toBe(store);
    expect(store.getState()).toHaveProperty('board');
    expect(store.getState()).toHaveProperty('app');
  });
});
