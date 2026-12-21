<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Lanyard\Agents\YourAgents;

class RevokeAgentController extends Controller
{
    /**
     * Your agents' "Revoke", as JSON for the Nuxt app: Lanyard's own route
     * answers with a redirect, which fetch() can't show. The person takes
     * back one of their own agents; one that isn't theirs, or no longer
     * acts for them, is a 422 on client_id.
     */
    public function __invoke(Request $request, YourAgents $agents): Response
    {
        $clientId = $request->validate(['client_id' => ['required', 'string']])['client_id'];

        $agents->withdraw((string) $request->user()->id, $clientId);

        return response()->noContent();
    }
}
