from typing import Optional
import difflib
import os
import json
from anthropic import AsyncAnthropic

class LLMService:
    # Prompt templates
    FULL_SUMMARY_PROMPT = """You are a medical assistant summarizing patient information. Create a concise, clinically
    relevant I summary of the patient’s condition after the last visit, and what they should expect/focus on during the
    next visit of the following medical content.

Focus on:
- Chief complaints and presenting symptoms
- Key diagnoses or medical conditions
- Important medications and treatments
- Relevant test results or procedures
- Follow-up recommendations or care plans

Keep the summary brief (one paragraph only) and use medical terminology appropriately.

Content to summarize:
{content}
"""

    FULL_SUMMARY_WITH_CONTEXT_PROMPT = """You are a medical assistant summarizing a patient transcript. Create a concise, 
    clinically relevant I summary of the patient’s condition after the last visit, and what they should expect/focus on 
    during the next visit of the transcript below.

Patient Medical History Summary:
{medical_history_summary}

Current Transcript to Summarize:
{content}

Focus on summarizing ONLY the current transcript, but you may reference the medical history for context. Include:
- Chief complaints and presenting symptoms from this visit
- New diagnoses or changes to existing conditions
- Medications discussed or prescribed in this visit
- Test results or procedures from this visit
- Follow-up recommendations from this visit

Keep the summary brief (one paragraph only) and use medical terminology appropriately.
"""

    DIFF_SUMMARY_PROMPT = """You are a medical assistant updating a summary of the patient's condition after the last visit, 
    and what they should expect/focus on during the next visit based on new changes.

Current Summary:
{current_summary}

Changes made to the medical record (in diff format):
{content_diff}

**IMPORTANT:** Before doing anything else, analyze the changes. If the changes are only a **typo, spelling correction, or formatting fix** (e.g., adding or removing a single letter like 'd'), return the exact phrase "no changes" (without quotes). This indicates the summary does not need updating.

Otherwise, provide an updated summary that:
1. Incorporates any new medical information
2. Updates any changed information
3. Maintains relevant information that hasn't changed
4. Remains concise (one paragraph only) and clinically focused
5. 
"""

    @staticmethod
    async def generate_summary(content: str, medical_history_summary: Optional[str] = None) -> str:
        """
        Generate a summary of the provided content using Anthropic API.
        If medical_history_summary is provided, it will be used as context for transcript summaries.
        """
        api_key = os.getenv("ANTHROPIC_API_KEY")
        if not api_key:
            # Fallback to stub if no API key
            word_count = len(content.split())
            return f"Medical summary pending: Document contains {word_count} words. [No API key set]"
        
        # Use context-aware prompt if medical history is provided (for transcripts)
        if medical_history_summary:
            prompt = LLMService.FULL_SUMMARY_WITH_CONTEXT_PROMPT.format(
                medical_history_summary=medical_history_summary,
                content=content
            )
            prompt_type = "FULL_WITH_CONTEXT"
        else:
            prompt = LLMService.FULL_SUMMARY_PROMPT.format(content=content)
            prompt_type = "FULL"
        
        # Log the LLM call
        print("\n" + "="*80)
        print(f"🤖 LLM CALL: generate_summary ({prompt_type})")
        print("-"*80)
        print(f"Prompt length: {len(prompt)} characters")
        if medical_history_summary:
            print(f"Medical history context: {len(medical_history_summary)} chars")
        print(f"Content length: {len(content)} characters")
        print("-"*80)
        print("PROMPT PREVIEW:")
        print(prompt)
        print("-"*80)
        
        try:
            client = AsyncAnthropic(api_key=api_key)
            print("📡 Calling Anthropic API...")
            response = await client.messages.create(
                model="claude-3-haiku-20240307",  # Using Haiku for speed and cost efficiency
                max_tokens=500,
                temperature=0.3,
                messages=[
                    {"role": "user", "content": prompt}
                ]
            )
            result = response.content[0].text.strip()
            
            # Log the response
            print("✅ LLM Response received")
            print(f"Response length: {len(result)} characters")
            print("-"*80)
            print("RESPONSE:")
            print(result)
            print("="*80 + "\n")
            
            return result
        except Exception as e:
            # Log error and return fallback
            print(f"❌ LLM API error: {e}")
            print("="*80 + "\n")
            return f"Summary generation failed. Please try again. [API Error]"
    
    @staticmethod
    async def update_summary_with_diff(current_summary: str, content_diff: str, new_content: str) -> str:
        """
        Update an existing summary based on the diff between old and new content.
        Intelligently decides whether to use diff-based update or full regeneration based on prompt length.
        """
        api_key = os.getenv("ANTHROPIC_API_KEY")
        if not api_key:
            # Fallback to stub if no API key
            return f"Medical summary update pending. [No API key set]"
        
        # Create both prompts
        diff_prompt = LLMService.DIFF_SUMMARY_PROMPT.format(
            current_summary=current_summary,
            content_diff=content_diff
        )
        full_prompt = LLMService.FULL_SUMMARY_PROMPT.format(content=new_content)

        print("DIFF", diff_prompt)

        print("FULL", full_prompt)
        # Compare prompt lengths - if diff prompt is less than 50% of full prompt, use diff
        diff_prompt_length = len(diff_prompt)
        full_prompt_length = len(full_prompt)
        
        if diff_prompt_length < full_prompt_length:
            # Use diff-based update - more efficient
            prompt = diff_prompt
            using_diff = True
            prompt_type = "DIFF"
        else:
            # Generate from scratch - diff is too large
            prompt = full_prompt
            using_diff = False
            prompt_type = "FULL_REGENERATION"
        
        # Log the LLM call
        print("\n" + "="*80)
        print(f"🤖 LLM CALL: update_summary_with_diff ({prompt_type})")
        print("-"*80)
        print(f"Decision: Diff prompt ({diff_prompt_length} chars) vs Full prompt ({full_prompt_length} chars)")
        print(f"Using: {prompt_type} - {'Diff is efficient' if using_diff else 'Diff too large, regenerating'}")
        print(f"Prompt length: {len(prompt)} characters")
        print("-"*80)
        print("PROMPT PREVIEW:")
        print(prompt)
        print("-"*80)
        
        try:
            client = AsyncAnthropic(api_key=api_key)
            print("📡 Calling Anthropic API...")
            response = await client.messages.create(
                model="claude-3-haiku-20240307",  # Using Haiku for speed and cost efficiency
                max_tokens=500,
                temperature=0.3,
                messages=[
                    {"role": "user", "content": prompt}
                ]
            )
            result = response.content[0].text.strip()
            
            # Log the response
            print("✅ LLM Response received")
            print(f"Response length: {len(result)} characters")
            
            # Check if LLM indicated no changes needed
            if using_diff and result.lower() == "no changes":
                print("🔄 LLM returned 'no changes' - keeping existing summary")
                print("="*80 + "\n")
                return current_summary
            
            print("-"*80)
            print("RESPONSE:")
            print(result)
            print("="*80 + "\n")
            
            return result
        except Exception as e:
            # Log error and return current summary as fallback
            print(f"❌ LLM API error during update: {e}")
            print("="*80 + "\n")
            return current_summary  # Keep existing summary on error
    
    @staticmethod
    def create_content_diff(old_content: str, new_content: str) -> str:
        """
        Create a concise diff between old and new content for LLM processing.
        Only includes changed lines, not context.
        """
        old_lines = old_content.splitlines(keepends=True)
        new_lines = new_content.splitlines(keepends=True)
        
        # Use unified_diff with n=0 to minimize context lines
        diff = list(difflib.unified_diff(
            old_lines, 
            new_lines, 
            fromfile='previous', 
            tofile='current',
            n=0  # No context lines, only changes
        ))
        
        # Filter to only include actual changes (lines starting with +, -, or @@)
        filtered_diff = []
        for line in diff:
            # Include header lines and actual changes
            if line.startswith('---') or line.startswith('+++') or line.startswith('@@') or line.startswith('+') or line.startswith('-'):
                # Skip the --- and +++ file headers as they're not needed
                if not (line.startswith('---') or line.startswith('+++')):
                    filtered_diff.append(line)
        
        # If the diff is empty or only has headers, return a simple format
        if len(filtered_diff) <= 1:
            return "No meaningful changes detected."
        
        return ''.join(filtered_diff)