import React from 'react';
import { createBrowserRouter } from 'react-router-dom';
import { AppShell } from './layout/AppShell';
import { AdminPage } from '../features/admin/AdminPage';
import { DetailPage } from '../features/detail/DetailPage';
import { PlayerPage } from '../features/player/PlayerPage';
import { SearchPage } from '../features/search/SearchPage';
import { Top250Page } from '../features/top250/Top250Page';

export const routes = [
  {
    path: '/',
    element: <AppShell />,
    children: [
      {
        index: true,
        element: <SearchPage />,
      },
      {
        path: 'admin',
        element: <AdminPage />,
      },
      {
        path: 'detail/:sourceId/:vodId',
        element: <DetailPage />,
      },
      {
        path: 'top250',
        element: <Top250Page />,
      },
      {
        path: 'play/:sourceId/:vodId',
        element: <PlayerPage />,
      },
    ],
  },
];

export function createAppRouter() {
  return createBrowserRouter(routes);
}
