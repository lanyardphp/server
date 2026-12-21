<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Lanyard\Access\AccessRequests;
use Lanyard\Http\Controllers\AccessRequestController;

class AskForAccessController extends Controller
{
    /**
     * Your apps' "Ask for access", as JSON for the Nuxt app: Lanyard's own
     * route answers with a redirect, which fetch() can't show. The person
     * asks for themselves, within Lanyard's limit per person; an app they
     * can't ask for is a 422 on client_id, too many asks a 429.
     */
    public function __invoke(Request $request, AccessRequestController $lanyard, AccessRequests $accessRequests): Response
    {
        $clientId = $request->validate(['client_id' => ['required', 'string']])['client_id'];

        $lanyard->ask($request, $accessRequests, (string) $request->user()->id, $clientId);

        return response()->noContent();
    }
}
